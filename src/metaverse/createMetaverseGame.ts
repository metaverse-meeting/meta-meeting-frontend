import Phaser from 'phaser'
import type { Multiplayer, World } from './createMultiplayer'
import {
  HEIGHT, MAX_X, MAX_Y, MIN_X, MIN_Y, PLAYER_SIZE, WIDTH, type Player, type Position,
} from './prototypeProtocol'

const MOVE_SPEED = 200
const POSITION_INTERVAL_MS = 100
const DEFAULT_COLOR = 0x2563eb
const LABEL_OFFSET = PLAYER_SIZE / 2 + 3

type RemoteCharacter = { body: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }

class MetaverseScene extends Phaser.Scene {
  private readonly onPosition: (position: Position) => void
  private readonly multiplayer: Multiplayer
  private readonly remoteCharacters = new Map<string, RemoteCharacter>()
  private lastWorld?: World
  private player!: Phaser.GameObjects.Rectangle
  private playerLabel!: Phaser.GameObjects.Text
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
    this.player = this.add.rectangle(WIDTH / 2, HEIGHT / 2, PLAYER_SIZE, PLAYER_SIZE, DEFAULT_COLOR)
    this.playerLabel = this.createLabel('')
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

  update(time: number, delta: number) {
    this.syncWorld(this.multiplayer.getWorld())
    if (!this.chatFocused) this.moveLocalPlayer(delta)
    const { player } = this
    this.placeLabel(this.playerLabel, player)
    this.multiplayer.setPosition(player.x, player.y)

    if (time < this.nextPositionUpdate) return
    const x = Math.round(player.x)
    const y = Math.round(player.y)
    if (x === this.lastPosition?.x && y === this.lastPosition.y) return

    this.nextPositionUpdate = time + POSITION_INTERVAL_MS
    this.lastPosition = { x, y }
    this.onPosition(this.lastPosition)
  }

  // 채팅 포커스 전환 시 이동 키 초기화
  setChatFocused(focused: boolean) {
    this.chatFocused = focused
    this.input?.keyboard?.resetKeys()
  }

  private moveLocalPlayer(delta: number) {
    const { cursors, wasd, direction, player } = this
    direction.set(
      Number(cursors.right.isDown || wasd.right.isDown) -
        Number(cursors.left.isDown || wasd.left.isDown),
      Number(cursors.down.isDown || wasd.down.isDown) -
        Number(cursors.up.isDown || wasd.up.isDown),
    )
    direction.normalize().scale((MOVE_SPEED * delta) / 1000)
    player.setPosition(
      Phaser.Math.Clamp(player.x + direction.x, MIN_X, MAX_X),
      Phaser.Math.Clamp(player.y + direction.y, MIN_Y, MAX_Y),
    )
  }

  private createLabel(text: string) {
    return this.add.text(0, 0, text, {
      fontFamily: 'sans-serif', fontSize: '13px', color: '#111827',
    }).setDepth(1)
  }

  private placeLabel(label: Phaser.GameObjects.Text, position: Position) {
    const above = position.y >= LABEL_OFFSET + label.height
    const halfWidth = label.width / 2
    label.setOrigin(0.5, above ? 1 : 0).setPosition(
      Phaser.Math.Clamp(position.x, halfWidth, WIDTH - halfWidth),
      position.y + (above ? -LABEL_OFFSET : LABEL_OFFSET),
    )
  }

  private createRemote(player: Player): RemoteCharacter {
    return {
      body: this.add.rectangle(player.x, player.y, PLAYER_SIZE, PLAYER_SIZE),
      label: this.createLabel(player.nickname),
    }
  }

  private syncWorld(world: World) {
    if (world === this.lastWorld) return
    if (world.self !== this.lastWorld?.self) {
      this.playerLabel.setText(world.self?.nickname ?? '')
      this.player.setFillStyle(world.self ? Number.parseInt(world.self.color.slice(1), 16) : DEFAULT_COLOR)
      if (world.self) this.player.setPosition(world.self.x, world.self.y)
    }
    this.lastWorld = world

    for (const [id, { body, label }] of this.remoteCharacters) {
      if (world.peers.has(id)) continue
      body.destroy()
      label.destroy()
      this.remoteCharacters.delete(id)
    }
    for (const [id, player] of world.peers) {
      const character = this.remoteCharacters.get(id) ?? this.createRemote(player)
      character.body.setPosition(player.x, player.y).setFillStyle(Number.parseInt(player.color.slice(1), 16))
      character.label.setText(player.nickname)
      this.placeLabel(character.label, player)
      this.remoteCharacters.set(id, character)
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
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: '#e5e7eb',
    scene,
  })
  return {
    destroy: () => game.destroy(true),
    setChatFocused: (focused: boolean) => scene.setChatFocused(focused),
  }
}
