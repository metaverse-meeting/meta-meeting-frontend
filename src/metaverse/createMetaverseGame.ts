import Phaser from 'phaser'
import plazaArt from '../assets/plaza/final-map.png'
import { WORLD_AVATAR_ART, ONBOARDING_AVATAR_ART, CAMPUS_ART, getDemoAvatarId } from '../assets/designAssets'
import type { Multiplayer, World } from './createMultiplayer'
import { placeLabel } from './labelPlacement'
import { moveOnPlaza, type Rect } from './plazaMap'
import { LEGACY_PLAZA, SPACES, findInteraction, getDesignCampus, type Interaction, type Space, type SpaceKey } from './spaces'
import { avatarTexture, renderSpace } from './plazaArt'
import { WHISPER_RANGE, type WhisperPeer } from '../chat/whisperDemo'
import type { ChatMessage, Facing, Player, Position } from './prototypeProtocol'

const LOCAL_WORLD: World = { self: null, peers: new Map() }
type Interactions = {
  onTarget(target?: Interaction): void
  onPlazaArtUnavailable(): void
  onInteract(target: Interaction): void
  onNearbyPeer(peer?: WhisperPeer): void
  onSelectPeer(peer: WhisperPeer): void
  onWhisper(peer: WhisperPeer): void
}

const MOVE_SPEED = 200
const POSITION_INTERVAL_MS = 100
const DEFAULT_COLOR = '#2563eb'
const WALK_FRAME_MS = 125
const REMOTE_WALK_TIMEOUT_MS = 150
const BUBBLE_DURATION_MS = 3500
const BUBBLE_MAX_CHARACTERS = 48

type Avatar = {
  body: Phaser.GameObjects.Image
  shadow?: Phaser.GameObjects.Ellipse
  selfMarker?: Phaser.GameObjects.Polygon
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
  private readonly touchDirections = new Map<number, Facing>()
  private readonly direction = new Phaser.Math.Vector2()
  private lastPosition?: Position
  private nextPositionUpdate = 0
  private chatFocused = false
  private spaceKey: SpaceKey = 'plaza'
  private scenicCampus?: Space
  private pendingSpace?: SpaceKey
  private campusAvatarUserId?: string
  private pairView = false
  private mapView!: ReturnType<typeof renderSpace>
  private target?: Interaction
  private nearbyPeer?: WhisperPeer
  private readonly interactions?: Interactions

  private readonly identity?: { nickname: string; avatarId?: string }

  constructor(onPosition: (position: Position) => void, multiplayer: Multiplayer, interactions?: Interactions, identity?: { nickname: string; avatarId?: string }) {
    super('metaverse')
    this.identity = identity
    this.onPosition = onPosition
    this.multiplayer = multiplayer
    this.interactions = interactions
  }

  private get space() {
    if (this.spaceKey === 'plaza') return this.interactions ? SPACES.plaza : LEGACY_PLAZA
    return this.scenicCampus ?? SPACES[this.spaceKey]
  }

  // 캠퍼스 및 정적 아바타 텍스처 로드
  preload() {
    if (this.interactions) this.load.image('final-plaza', plazaArt)
    for (const [key, url] of Object.entries(CAMPUS_ART)) this.load.image('campus-art-' + key, url)
    for (const [key, url] of Object.entries({ ...WORLD_AVATAR_ART, ...ONBOARDING_AVATAR_ART })) if (url) this.load.image('design-avatar-' + key, url)
  }

  create() {
    this.local = this.createAvatar(this.space.spawn)
    this.mapView = this.renderMap()
    const camera = this.cameras.main
    camera.setBounds(0, 0, this.space.width, this.space.height)
    camera.startFollow(this.local.body, true)
    this.resizeCamera(this.scale.gameSize)
    this.scale.on(Phaser.Scale.Events.RESIZE, this.resizeCamera, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.resizeCamera, this)
    })

    const keyboard = this.input.keyboard!
    keyboard.on('keydown-E', this.onInteractKey, this)
    keyboard.on('keydown-Q', this.onWhisperKey, this)
    const clearTouch = () => this.touchDirections.clear()
    this.game.events.on(Phaser.Core.Events.BLUR, clearTouch)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard.off('keydown-E', this.onInteractKey, this)
      keyboard.off('keydown-Q', this.onWhisperKey, this)
      this.game.events.off(Phaser.Core.Events.BLUR, clearTouch)
    })
    const { W, A, S, D } = Phaser.Input.Keyboard.KeyCodes
    this.cursors = keyboard.createCursorKeys()
    this.wasd = {
      up: keyboard.addKey(W),
      down: keyboard.addKey(S),
      left: keyboard.addKey(A),
      right: keyboard.addKey(D),
    }
    if (this.pendingSpace) {
      this.enterSpace(this.pendingSpace)
      this.pendingSpace = undefined
    }
  }

  // 통신 경로와 현재 공간에 맞춘 배경 선택
  private renderMap() {
    if (this.spaceKey === 'plaza') {
      if (!this.interactions) return renderSpace(this, this.space, 'legacy')
      const artwork = this.textures.exists('final-plaza') ? 'final-plaza' : undefined
      if (!artwork) this.interactions.onPlazaArtUnavailable()
      return renderSpace(this, this.space, 'plaza', artwork)
    }
    return renderSpace(this, this.space, 'campus', this.scenicCampus ? 'campus-art-' + this.spaceKey : undefined)
  }

  // 뷰포트 크기와 픽셀 배율에 맞춘 카메라 설정
  private resizeCamera({ width, height }: Phaser.Structs.Size) {
    const map = this.space
    if (this.interactions && this.spaceKey === 'plaza') {
      const zoom = Math.max(0.65, width / 1440, height / 810)
      this.cameras.main.setSize(width, height).setZoom(zoom)
        .setBounds(0, 0, map.width, map.height).setBackgroundColor('#fff0d8')
        .startFollow(this.local.body, false, 1, 1, 0, Math.min(200, height / zoom / 4))
      return
    }
    if (this.scenicCampus) {
      // 원본 비율의 화면 채움과 캐릭터 기준 월드 경계 추적
      this.cameras.main.setSize(width, height)
        .setZoom(Math.max(width / map.width, height / map.height))
        .setBounds(0, 0, map.width, map.height)
        .startFollow(this.local.body)
      return
    }
    this.cameras.main.setBounds(0, 0, map.width, map.height)
      .startFollow(this.local.body, true).setBackgroundColor('#a8cb77')
    const baseZoom = Math.max(1, Math.ceil(Math.max(width / map.width, height / map.height) * 2) / 2)
    const zoom = this.pairView ? baseZoom * 1.5 : baseZoom
    this.cameras.main.setSize(width, height).setZoom(zoom)
      .setFollowOffset(0, Math.min(72, height / zoom / 6))
  }

  // 대학 지형을 재사용하는 1:1 카메라 설정
  setPairView(active: boolean) {
    if (this.spaceKey === 'plaza' || this.pairView === active) return
    this.pairView = active
    this.resizeCamera(this.scale.gameSize)
  }

  update(time: number, delta: number) {
    const world = this.spaceKey === 'plaza' ? this.multiplayer.getWorld() : LOCAL_WORLD
    this.syncWorld(world, time)
    const localMoving = !this.chatFocused && this.moveLocalPlayer(delta)
    const { x, y } = this.local.body
    if (this.spaceKey === 'plaza') this.multiplayer.setPosition(x, y, this.local.facing, localMoving)
    if (this.interactions) {
      const target = findInteraction(this.space.interactions, this.local.body)
      if (target !== this.target) {
        for (const item of this.mapView.labels) {
          const active = item.target === target
          if (this.spaceKey === 'plaza' && this.textures.exists('final-plaza')) {
            item.label.setBackgroundColor(active ? '#2a2c31' : '#ffffff')
              .setColor(active ? '#ffffff' : '#1b1c20')
          } else {
            item.marker.setStrokeStyle(active ? 4 : 3, active ? 0xffedbb : 0x344b45)
          }
        }
        this.target = target
        this.interactions.onTarget(target)
      }
    }
    this.updateNearbyPeer(world)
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
    if (!this.local) {
      this.pendingSpace = key
      return
    }
    if (key === this.spaceKey) return
    this.campusAvatarUserId = key !== 'plaza' ? this.lastWorld?.self?.id : undefined
    const nickname = this.local.label.text
    this.syncWorld(LOCAL_WORLD, 0)
    if (key !== 'plaza') this.local.label.setText(nickname)
    this.bubbles.clear()
    this.pairView = false
    this.spaceKey = key
    this.scenicCampus = key !== 'plaza' && this.textures.exists('campus-art-' + key)
      ? getDesignCampus(key) : undefined
    this.target = undefined
    this.interactions?.onTarget()
    this.nearbyPeer = undefined
    this.interactions?.onNearbyPeer()
    for (const object of this.mapView.objects) object.destroy()
    const map = this.space
    this.mapView = this.renderMap()
    this.local.body.setPosition(map.spawn.x, map.spawn.y)
    this.local.facing = 'down'
    this.cameras.main.setBounds(0, 0, map.width, map.height)
    this.resizeCamera(this.scale.gameSize)
    if (!this.reducedMotion.matches) this.cameras.main.fadeIn(150, 28, 44, 37)
    this.touchDirections.clear()
    this.input.keyboard?.resetKeys()
  }

  private onInteractKey(event: KeyboardEvent) {
    if (!event.repeat && !event.isComposing && event.keyCode !== 229) this.interact()
  }

  private onWhisperKey(event: KeyboardEvent) {
    if (event.repeat || event.isComposing || event.keyCode === 229 || this.chatFocused || !this.nearbyPeer) return
    this.interactions?.onWhisper(this.nearbyPeer)
  }

  isPeerNearby(id: string) {
    const avatar = this.remoteCharacters.get(id)
    return this.spaceKey === 'plaza' && !!avatar &&
      Math.hypot(avatar.body.x - this.local.body.x, avatar.body.y - this.local.body.y) <= WHISPER_RANGE
  }

  // 가장 가까운 광장 참가자 선택
  private updateNearbyPeer(world: World) {
    if (!this.interactions) return
    let nearest: WhisperPeer | undefined
    let min = WHISPER_RANGE
    for (const [id, avatar] of this.remoteCharacters) {
      const distance = Math.hypot(avatar.body.x - this.local.body.x, avatar.body.y - this.local.body.y)
      const player = world.peers.get(id)
      if (!player || distance > min) continue
      min = distance
      nearest = { id, nickname: player.nickname }
    }
    if (nearest?.id === this.nearbyPeer?.id && nearest?.nickname === this.nearbyPeer?.nickname) return
    this.nearbyPeer = nearest
    this.interactions.onNearbyPeer(nearest)
  }

  interact() {
    if (!this.chatFocused && this.target) this.interactions?.onInteract(this.target)
  }

  // 포인터별 터치 방향 및 해제
  setTouchDirection(pointer: number, direction?: Facing) {
    if (direction && !this.chatFocused) this.touchDirections.set(pointer, direction)
    else this.touchDirections.delete(pointer)
  }

  // 채팅 및 모달 포커스 전환 시 이동 키 초기화
  setChatFocused(focused: boolean) {
    this.chatFocused = focused
    this.touchDirections.clear()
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
    const touch = new Set(this.touchDirections.values())
    direction.set(
      Number(cursors.right.isDown || wasd.right.isDown || touch.has('right')) -
        Number(cursors.left.isDown || wasd.left.isDown || touch.has('left')),
      Number(cursors.down.isDown || wasd.down.isDown || touch.has('down')) -
        Number(cursors.up.isDown || wasd.up.isDown || touch.has('up')),
    )
    if (direction.lengthSq() === 0) return false
    if (direction.x !== 0) local.facing = direction.x > 0 ? 'right' : 'left'
    else local.facing = direction.y > 0 ? 'down' : 'up'
    direction.normalize().scale((MOVE_SPEED * Math.min(delta, 50)) / 1000)
    const position = moveOnPlaza(local.body, direction.x, direction.y, this.space)
    const moved = position.x !== local.body.x || position.y !== local.body.y
    local.body.setPosition(position.x, position.y)
    return moved
  }

  // 아바타와 발밑 그림자·내 캐릭터 표식 생성
  private createAvatar(position: Position, player?: Player): Avatar {
    const color = player?.color ?? DEFAULT_COLOR
    const facing = player?.facing ?? 'down'
    const body = this.add.image(position.x, position.y, this.playerTexture(color, facing, 0, player?.id))
    this.sizeAvatar(body)
    const shadow = this.interactions ? this.add.ellipse(position.x, position.y, 24, 7, 0x3a3445, 0.23) : undefined
    const selfMarker = this.interactions && !player
      ? this.add.polygon(0, 0, [0, 0, 3, 0, 9, 6, 15, 0, 18, 0, 18, 3, 9, 12, 0, 3], 0x2a2c31)
        .setOrigin(0.5, 1).setDepth(9998)
      : undefined
    const label = this.add.text(0, 0, player?.nickname ?? this.identity?.nickname ?? '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: this.interactions && player ? '#54575e' : '#ffffff',
      backgroundColor: this.interactions ? (player ? '#ffffff' : '#2a2c31') : '#20342d', padding: { x: 4, y: 2 },
      align: 'center', wordWrap: { width: 116, useAdvancedWrap: true },
    }).setDepth(10_000)
    const bubble = this.add.text(0, 0, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#273c31', align: 'center',
      backgroundColor: '#fff8e7', padding: { x: 8, y: 5 },
      wordWrap: { width: 148, useAdvancedWrap: true },
    }).setOrigin(0.5, 1).setDepth(10_001).setVisible(false)
    return { body, shadow, selfMarker, label, bubble, color, facing, movingUntil: 0 }
  }

  // 고정 오브젝트를 피하는 닉네임 배치
  private layoutNicknames() {
    const space = this.space
    const avatars = [this.local, ...this.remoteCharacters.values()]
    const occupied: Rect[] = avatars.map(({ body }) => ({
      x: body.x - body.displayWidth / 2, y: body.y - body.displayHeight * body.originY,
      width: body.displayWidth, height: body.displayHeight,
    }))
    for (const { marker, label } of this.mapView.labels) {
      occupied.push(marker.getBounds(), label.getBounds())
    }
    for (const { body, label } of avatars) {
      const minimumSize = this.scenicCampus ? 25 : 12
      const fontSize = this.interactions ? Math.round(Math.max(minimumSize, 12 / this.cameras.main.zoom)) : minimumSize
      if (label.style.fontSize !== fontSize + 'px') label.setFontSize(fontSize)
      label.setVisible(label.text.length > 0)
      if (!label.visible) continue
      const useFootLabel = Boolean(this.interactions && body.y + label.height + 8 <= space.height)
      const nearTop = body.y < body.displayHeight + label.height + 8
      const preferred = {
        x: body.x - label.width / 2,
        y: useFootLabel || nearTop ? body.y + 8 : body.y - body.displayHeight - 4 - label.height,
        width: label.width,
        height: label.height,
      }
      const rect = placeLabel(preferred, space, occupied, useFootLabel || nearTop ? 1 : -1)
      occupied.push(rect)
      label.setPosition(rect.x, rect.y)
    }
  }

  // 사용자 ID 기반 정적 코디와 기존 스프라이트 선택
  private playerTexture(color: string, facing: Facing, frame: number, id?: string, own = false) {
    const selected = own ? this.identity?.avatarId : undefined
    const key = 'design-avatar-' + (selected ?? getDemoAvatarId(id ?? ''))
    return (this.interactions || selected) && this.textures.exists(key) ? key : avatarTexture(this, color, facing, frame)
  }

  private avatarHeight(key: string) {
    if (!key.startsWith('design-avatar-')) return 42
    if (this.scenicCampus) return 100
    return this.spaceKey === 'plaza' ? 80 : 42
  }

  // 발밑 기준 정적 아바타 크기와 원본 비율 적용
  private sizeAvatar(body: Phaser.GameObjects.Image) {
    const designed = body.texture.key.startsWith('design-avatar-')
    const height = this.avatarHeight(body.texture.key)
    body.setOrigin(0.5, designed ? 0.97 : 0.9)
      .setDisplaySize(designed ? height * body.frame.realWidth / body.frame.realHeight : 32, height)
  }

  private renderAvatar(avatar: Avatar, id: string | undefined, time: number, moving: boolean) {
    const { body, shadow, selfMarker, label, bubble, color, facing } = avatar
    const frame = moving ? 1 + Math.floor(time / WALK_FRAME_MS) % 2 : 0
    const key = this.playerTexture(color, facing, frame, id ?? this.campusAvatarUserId, avatar === this.local)
    if (body.texture.key !== key) {
      body.setTexture(key)
      this.sizeAvatar(body)
    }
    if (body.displayHeight !== this.avatarHeight(key)) this.sizeAvatar(body)
    body.setDepth(body.y)
    shadow?.setPosition(body.x, body.y).setDisplaySize(body.displayWidth * 0.74, body.displayWidth * 0.2).setDepth(body.y - 0.5)
    selfMarker?.setPosition(body.x, body.getTopCenter().y - 6).setScale(Math.max(1, body.displayHeight / 64))

    const notice = id ? this.bubbles.get(id) : undefined
    if (!notice || notice.expiresAt <= performance.now()) {
      if (id && notice) this.bubbles.delete(id)
      bubble.setVisible(false)
      return
    }

    if (bubble.text !== notice.text) bubble.setText(notice.text)
    const preferredY = this.interactions
      ? body.getTopCenter().y - (selfMarker?.displayHeight ?? 0) - 8
      : label.y - 4
    const bubbleY = preferredY < bubble.height ? body.y + 26 + bubble.height : preferredY
    bubble.setPosition(Phaser.Math.Clamp(body.x, bubble.width / 2, this.space.width - bubble.width / 2), bubbleY)
      .setVisible(true)
  }

  private syncWorld(world: World, time: number) {
    if (world === this.lastWorld) return
    if (world.self !== this.lastWorld?.self) {
      if (this.lastWorld?.self) this.bubbles.delete(this.lastWorld.self.id)
      this.local.label.setText(this.identity?.nickname ?? world.self?.nickname ?? '')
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
      avatar.shadow?.destroy()
      avatar.selfMarker?.destroy()
      avatar.label.destroy()
      avatar.bubble.destroy()
      this.bubbles.delete(id)
      this.remoteCharacters.delete(id)
    }
    for (const [id, player] of world.peers) {
      const existing = this.remoteCharacters.get(id)
      const avatar = existing ?? this.createAvatar(player, player)
      if (!existing && this.interactions) avatar.body.setInteractive().on('pointerdown', () => {
        if (this.chatFocused) return
        const peer = this.multiplayer.getWorld().peers.get(id)
        if (peer) this.interactions?.onSelectPeer({ id, nickname: peer.nickname })
      })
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

// Phaser 게임 인스턴스 초기화와 제어 인터페이스
export function createMetaverseGame(
  parent: HTMLElement,
  onPosition: (position: Position) => void,
  multiplayer: Multiplayer,
  interactions?: Interactions,
  identity?: { nickname: string; avatarId?: string },
) {
  const scene = new MetaverseScene(onPosition, multiplayer, interactions, identity)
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
    interact: () => scene.interact(),
    setPairView: (active: boolean) => scene.setPairView(active),
    isPeerNearby: (id: string) => scene.isPeerNearby(id),
    setTouchDirection: (pointer: number, direction?: Facing) => scene.setTouchDirection(pointer, direction),
    destroy: () => game.destroy(true),
    setChatFocused: (focused: boolean) => scene.setChatFocused(focused),
    showChatBubble: (message: ChatMessage) => scene.showChatBubble(message),
  }
}
