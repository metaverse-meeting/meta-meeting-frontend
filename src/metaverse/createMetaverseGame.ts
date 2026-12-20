import Phaser from 'phaser'
import type { Multiplayer, World } from './createMultiplayer'
import { START_POSITIONS, WORLD_HEIGHT, WORLD_WIDTH, moveOnPlaza } from './plazaMap'
import { avatarTexture, renderPlaza } from './plazaArt'
import type { ChatMessage, Facing, Player, Position } from './prototypeProtocol'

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
  private readonly direction = new Phaser.Math.Vector2()
  private lastPosition?: Position
  private nextPositionUpdate = 0
  private chatFocused = false

  constructor(onPosition: (position: Position) => void, multiplayer: Multiplayer) {
    super('metaverse')
    this.onPosition = onPosition
    this.multiplayer = multiplayer
  }

  create() {
    renderPlaza(this)
    this.local = this.createAvatar(START_POSITIONS[0])
    const camera = this.cameras.main
    camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
    camera.startFollow(this.local.body, true)
    this.resizeCamera(this.scale.gameSize)
    this.scale.on(Phaser.Scale.Events.RESIZE, this.resizeCamera, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.resizeCamera, this)
    })

    const keyboard = this.input.keyboard!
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
    const zoom = Math.max(1, Math.ceil(Math.max(width / WORLD_WIDTH, height / WORLD_HEIGHT) * 2) / 2)
    this.cameras.main.setSize(width, height).setZoom(zoom)
      .setFollowOffset(0, Math.min(72, height / zoom / 6))
  }

  update(time: number, delta: number) {
    const world = this.multiplayer.getWorld()
    this.syncWorld(world, time)
    const localMoving = !this.chatFocused && this.moveLocalPlayer(delta)
    this.renderAvatar(this.local, world.self?.id, time, localMoving)
    for (const [id, avatar] of this.remoteCharacters) {
      this.renderAvatar(avatar, id, time, time < avatar.movingUntil)
    }
    const { x, y } = this.local.body
    this.multiplayer.setPosition(x, y, this.local.facing, localMoving)
    if (time < this.nextPositionUpdate) return
    const position = { x: Math.round(x), y: Math.round(y) }
    if (position.x === this.lastPosition?.x && position.y === this.lastPosition.y) return

    this.nextPositionUpdate = time + POSITION_INTERVAL_MS
    this.lastPosition = position
    this.onPosition(position)
  }

  // 채팅 포커스 전환 시 이동 키 초기화
  setChatFocused(focused: boolean) {
    this.chatFocused = focused
    this.input?.keyboard?.resetKeys()
  }

  // 발신자별 최신 말풍선 갱신
  showChatBubble({ senderId, text }: ChatMessage) {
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
    const position = moveOnPlaza(local.body, direction.x, direction.y)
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
      stroke: '#364237', strokeThickness: 3,
    }).setOrigin(0.5, 1).setDepth(WORLD_HEIGHT + 1)
    const bubble = this.add.text(0, 0, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#273c31', align: 'center',
      backgroundColor: '#fff8e7', padding: { x: 8, y: 5 },
      wordWrap: { width: 148, useAdvancedWrap: true },
    }).setOrigin(0.5, 1).setDepth(WORLD_HEIGHT + 2).setVisible(false)
    return { body, label, bubble, color, facing, movingUntil: 0 }
  }

  private renderAvatar(avatar: Avatar, id: string | undefined, time: number, moving: boolean) {
    const { body, label, bubble, color, facing } = avatar
    const frame = moving ? 1 + Math.floor(time / WALK_FRAME_MS) % 2 : 0
    const key = avatarTexture(this, color, facing, frame)
    if (body.texture.key !== key) body.setTexture(key)
    body.setDepth(body.y)
    const labelY = body.y < 54 ? body.y + 22 : body.y - 41
    label.setPosition(Phaser.Math.Clamp(body.x, label.width / 2, WORLD_WIDTH - label.width / 2), labelY)

    const notice = id ? this.bubbles.get(id) : undefined
    if (!notice || notice.expiresAt <= performance.now()) {
      if (id && notice) this.bubbles.delete(id)
      bubble.setVisible(false)
      return
    }

    if (bubble.text !== notice.text) bubble.setText(notice.text)
    const preferredY = labelY - label.height - 4
    const bubbleY = preferredY < bubble.height ? body.y + 26 + bubble.height : preferredY
    bubble.setPosition(Phaser.Math.Clamp(body.x, bubble.width / 2, WORLD_WIDTH - bubble.width / 2), bubbleY)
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
) {
  const scene = new MetaverseScene(onPosition, multiplayer)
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
    destroy: () => game.destroy(true),
    setChatFocused: (focused: boolean) => scene.setChatFocused(focused),
    showChatBubble: (message: ChatMessage) => scene.showChatBubble(message),
  }
}
