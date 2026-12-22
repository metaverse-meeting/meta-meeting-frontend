import Phaser from 'phaser'
import type { Multiplayer, World } from './createMultiplayer'
import { placeLabel } from './labelPlacement'
import { moveOnPlaza, type Rect } from './plazaMap'
import { SPACES, findInteraction, type Interaction, type SpaceKey } from './spaces'
import { avatarTexture, renderSpace } from './plazaArt'
import type { ChatMessage, Facing, Player, Position } from './prototypeProtocol'

const LOCAL_WORLD: World = { self: null, peers: new Map() }
type Interactions = { onTarget(target?: Interaction): void; onInteract(target: Interaction): void }

const MOVE_SPEED = 200
const POSITION_INTERVAL_MS = 100
const DEFAULT_COLOR = '#2563eb'
const WALK_FRAME_MS = 125
const REMOTE_WALK_TIMEOUT_MS = 150
const BUBBLE_DURATION_MS = 3500
const BUBBLE_MAX_CHARACTERS = 48

type Avatar = {
  body: Phaser.GameObjects.Image
  label: Phaser.GameObjects.Text
  bubble: Phaser.GameObjects.Text
  color: string
  facing: Facing
  movingUntil: number
}

class MetaverseScene extends Phaser.Scene {
  private readonly onPosition: (position: Position) => void
  private readonly multiplayer: Multiplayer
  private readonly remoteCharacters = new Map<string, Avatar>()
  private readonly bubbles = new Map<string, { text: string; expiresAt: number }>()
  private lastWorld?: World
  private local!: Avatar
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys
  private wasd!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  private readonly direction = new Phaser.Math.Vector2()
  private lastPosition?: Position
  private nextPositionUpdate = 0
  private chatFocused = false
  private spaceKey: SpaceKey = 'plaza'
  private mapView!: ReturnType<typeof renderSpace>
  private target?: Interaction
  private readonly interactions?: Interactions

  constructor(onPosition: (position: Position) => void, multiplayer: Multiplayer, interactions?: Interactions) {
    super('metaverse')
    this.onPosition = onPosition
    this.multiplayer = multiplayer
    this.interactions = interactions
  }

  create() {
    this.local = this.createAvatar(SPACES.plaza.spawn)
    this.mapView = renderSpace(this, 'plaza', !!this.interactions)
    const camera = this.cameras.main
    camera.setBounds(0, 0, SPACES.plaza.width, SPACES.plaza.height)
    camera.startFollow(this.local.body, true)
    this.resizeCamera(this.scale.gameSize)
    this.scale.on(Phaser.Scale.Events.RESIZE, this.resizeCamera, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.resizeCamera, this)
    })

    const keyboard = this.input.keyboard!
    keyboard.on('keydown-E', this.interact, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => keyboard.off('keydown-E', this.interact, this))
    const { W, A, S, D } = Phaser.Input.Keyboard.KeyCodes
    this.cursors = keyboard.createCursorKeys()
    this.wasd = {
      up: keyboard.addKey(W),
      down: keyboard.addKey(S),
      left: keyboard.addKey(A),
      right: keyboard.addKey(D),
    }
  }

  // 뷰포트 크기와 픽셀 배율에 맞춘 카메라 설정
  private resizeCamera({ width, height }: Phaser.Structs.Size) {
    const map = SPACES[this.spaceKey]
    const zoom = Math.max(1, Math.ceil(Math.max(width / map.width, height / map.height) * 2) / 2)
    this.cameras.main.setSize(width, height).setZoom(zoom)
      .setFollowOffset(0, Math.min(72, height / zoom / 6))
  }

  update(time: number, delta: number) {
    const world = this.spaceKey === 'plaza' ? this.multiplayer.getWorld() : LOCAL_WORLD
    this.syncWorld(world, time)
    const localMoving = !this.chatFocused && this.moveLocalPlayer(delta)
    const { x, y } = this.local.body
    if (this.spaceKey === 'plaza') this.multiplayer.setPosition(x, y, this.local.facing, localMoving)
    if (this.interactions) {
      const target = findInteraction(SPACES[this.spaceKey].interactions, this.local.body)
      if (target !== this.target) {
        for (const item of this.mapView.labels) {
          const active = item.target === target
          item.marker.setStrokeStyle(active ? 4 : 3, active ? 0xffedbb : 0x344b45)
        }
        this.target = target
        this.interactions.onTarget(target)
      }
    }
    this.layoutNicknames()
    this.renderAvatar(this.local, world.self?.id, time, localMoving)
    for (const [id, avatar] of this.remoteCharacters) {
      this.renderAvatar(avatar, id, time, time < avatar.movingUntil)
    }
    if (time < this.nextPositionUpdate) return
    const position = { x: Math.round(x), y: Math.round(y) }
    if (position.x === this.lastPosition?.x && position.y === this.lastPosition.y) return

    this.nextPositionUpdate = time + POSITION_INTERVAL_MS
    this.lastPosition = position
    this.onPosition(position)
  }

  // 공간 데이터 적용 및 이전 오브젝트 정리
  enterSpace(key: SpaceKey) {
    if (key === this.spaceKey) return
    this.syncWorld(LOCAL_WORLD, 0)
    this.bubbles.clear()
    this.spaceKey = key
    this.target = undefined
    this.interactions?.onTarget()
    for (const object of this.mapView.objects) object.destroy()
    this.mapView = renderSpace(this, key, true)
    const map = SPACES[key]
    this.local.body.setPosition(map.spawn.x, map.spawn.y)
    this.local.facing = 'down'
    this.cameras.main.setBounds(0, 0, map.width, map.height)
    this.resizeCamera(this.scale.gameSize)
    if (!this.reducedMotion.matches) this.cameras.main.fadeIn(150, 28, 44, 37)
    this.input.keyboard?.resetKeys()
  }

  private interact(event: KeyboardEvent) {
    if (!event.repeat && !event.isComposing && event.keyCode !== 229 && !this.chatFocused && this.target) {
      this.interactions?.onInteract(this.target)
    }
  }

  // 채팅 및 모달 포커스 전환 시 이동 키 초기화
  setChatFocused(focused: boolean) {
    this.chatFocused = focused
    this.input?.keyboard?.resetKeys()
  }

  // 발신자별 최신 말풍선 갱신
  showChatBubble({ senderId, text }: ChatMessage) {
    if (this.spaceKey !== 'plaza') return
    const characters = Array.from(text.replace(/\s+/g, ' '))
    const preview = characters.length > BUBBLE_MAX_CHARACTERS
      ? characters.slice(0, BUBBLE_MAX_CHARACTERS - 1).join('') + '…'
      : characters.join('')
    this.bubbles.set(senderId, { text: preview, expiresAt: performance.now() + BUBBLE_DURATION_MS })
  }

  private moveLocalPlayer(delta: number): boolean {
    const { cursors, wasd, direction, local } = this
    direction.set(
      Number(cursors.right.isDown || wasd.right.isDown) -
        Number(cursors.left.isDown || wasd.left.isDown),
      Number(cursors.down.isDown || wasd.down.isDown) -
        Number(cursors.up.isDown || wasd.up.isDown),
    )
    if (direction.lengthSq() === 0) return false
    if (direction.x !== 0) local.facing = direction.x > 0 ? 'right' : 'left'
    else local.facing = direction.y > 0 ? 'down' : 'up'
    direction.normalize().scale((MOVE_SPEED * Math.min(delta, 50)) / 1000)
    const position = moveOnPlaza(local.body, direction.x, direction.y, SPACES[this.spaceKey])
    const moved = position.x !== local.body.x || position.y !== local.body.y
    local.body.setPosition(position.x, position.y)
    return moved
  }

  private createAvatar(position: Position, player?: Player): Avatar {
    const color = player?.color ?? DEFAULT_COLOR
    const facing = player?.facing ?? 'down'
    const body = this.add.image(position.x, position.y, avatarTexture(this, color, facing, 0))
      .setOrigin(0.5, 0.9).setScale(2)
    const label = this.add.text(0, 0, player?.nickname ?? '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#fff7e8',
      backgroundColor: '#20342d', padding: { x: 4, y: 2 },
      align: 'center', wordWrap: { width: 116, useAdvancedWrap: true },
    }).setDepth(10_000)
    const bubble = this.add.text(0, 0, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#273c31', align: 'center',
      backgroundColor: '#fff8e7', padding: { x: 8, y: 5 },
      wordWrap: { width: 148, useAdvancedWrap: true },
    }).setOrigin(0.5, 1).setDepth(10_001).setVisible(false)
    return { body, label, bubble, color, facing, movingUntil: 0 }
  }

  // 고정 오브젝트를 피하는 닉네임 배치
  private layoutNicknames() {
    const space = SPACES[this.spaceKey]
    const avatars = [this.local, ...this.remoteCharacters.values()]
    const occupied: Rect[] = avatars.map(({ body }) => ({
      x: body.x - 13, y: body.y - 39, width: 26, height: 40,
    }))
    for (const { marker, label } of this.mapView.labels) {
      occupied.push(marker.getBounds(), label.getBounds())
    }
    for (const { body, label } of avatars) {
      label.setVisible(label.text.length > 0)
      if (!label.visible) continue
      const nearTop = body.y < 65
      const preferred = {
        x: body.x - label.width / 2,
        y: nearTop ? body.y + 8 : body.y - 44 - label.height,
        width: label.width,
        height: label.height,
      }
      const rect = placeLabel(preferred, space, occupied, nearTop ? 1 : -1)
      occupied.push(rect)
      label.setPosition(rect.x, rect.y)
    }
  }

  private renderAvatar(avatar: Avatar, id: string | undefined, time: number, moving: boolean) {
    const { body, label, bubble, color, facing } = avatar
    const frame = moving ? 1 + Math.floor(time / WALK_FRAME_MS) % 2 : 0
    const key = avatarTexture(this, color, facing, frame)
    if (body.texture.key !== key) body.setTexture(key)
    body.setDepth(body.y)

    const notice = id ? this.bubbles.get(id) : undefined
    if (!notice || notice.expiresAt <= performance.now()) {
      if (id && notice) this.bubbles.delete(id)
      bubble.setVisible(false)
      return
    }

    if (bubble.text !== notice.text) bubble.setText(notice.text)
    const preferredY = label.y - 4
    const bubbleY = preferredY < bubble.height ? body.y + 26 + bubble.height : preferredY
    bubble.setPosition(Phaser.Math.Clamp(body.x, bubble.width / 2, SPACES[this.spaceKey].width - bubble.width / 2), bubbleY)
      .setVisible(true)
  }

  private syncWorld(world: World, time: number) {
    if (world === this.lastWorld) return
    if (world.self !== this.lastWorld?.self) {
      if (this.lastWorld?.self) this.bubbles.delete(this.lastWorld.self.id)
      this.local.label.setText(world.self?.nickname ?? '')
      this.local.color = world.self?.color ?? DEFAULT_COLOR
      if (world.self) {
        this.local.facing = world.self.facing
        this.local.body.setPosition(world.self.x, world.self.y)
      }
    }
    this.lastWorld = world

    for (const [id, avatar] of this.remoteCharacters) {
      if (world.peers.has(id)) continue
      avatar.body.destroy()
      avatar.label.destroy()
      avatar.bubble.destroy()
      this.bubbles.delete(id)
      this.remoteCharacters.delete(id)
    }
    for (const [id, player] of world.peers) {
      const avatar = this.remoteCharacters.get(id) ?? this.createAvatar(player, player)
      if (avatar.body.x !== player.x || avatar.body.y !== player.y) {
        avatar.movingUntil = time + REMOTE_WALK_TIMEOUT_MS
        avatar.body.setPosition(player.x, player.y)
      }
      if (player.moving !== undefined) {
        avatar.movingUntil = player.moving ? Number.POSITIVE_INFINITY : 0
      }
      avatar.color = player.color
      avatar.facing = player.facing
      if (avatar.label.text !== player.nickname) avatar.label.setText(player.nickname)
      this.remoteCharacters.set(id, avatar)
    }
  }
}

export function createMetaverseGame(
  parent: HTMLElement,
  onPosition: (position: Position) => void,
  multiplayer: Multiplayer,
  interactions?: Interactions,
) {
  const scene = new MetaverseScene(onPosition, multiplayer, interactions)
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: '100%',
      height: '100%',
    },
    backgroundColor: '#a8cb77',
    pixelArt: true,
    scene,
  })
  return {
    enterSpace: (key: SpaceKey) => scene.enterSpace(key),
    destroy: () => game.destroy(true),
    setChatFocused: (focused: boolean) => scene.setChatFocused(focused),
    showChatBubble: (message: ChatMessage) => scene.showChatBubble(message),
  }
}
