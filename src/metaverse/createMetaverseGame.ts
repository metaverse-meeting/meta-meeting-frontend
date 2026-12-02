import Phaser from 'phaser'

const WIDTH = 800
const HEIGHT = 500
const PLAYER_SIZE = 32
const HALF_PLAYER_SIZE = PLAYER_SIZE / 2
const MOVE_SPEED = 200
const POSITION_INTERVAL_MS = 100

export type Position = { x: number; y: number }

class MetaverseScene extends Phaser.Scene {
  private readonly onPosition: (position: Position) => void
  private player!: Phaser.GameObjects.Rectangle
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys
  private wasd!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>
  private readonly direction = new Phaser.Math.Vector2()
  private lastPosition?: Position
  private nextPositionUpdate = 0

  constructor(onPosition: (position: Position) => void) {
    super('metaverse')
    this.onPosition = onPosition
  }

  create() {
    this.player = this.add.rectangle(WIDTH / 2, HEIGHT / 2, PLAYER_SIZE, PLAYER_SIZE, 0x2563eb)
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
    const { cursors, wasd, direction, player } = this
    direction.set(
      Number(cursors.right.isDown || wasd.right.isDown) -
        Number(cursors.left.isDown || wasd.left.isDown),
      Number(cursors.down.isDown || wasd.down.isDown) -
        Number(cursors.up.isDown || wasd.up.isDown),
    )
    direction.normalize().scale((MOVE_SPEED * delta) / 1000)
    player.setPosition(
      Phaser.Math.Clamp(player.x + direction.x, HALF_PLAYER_SIZE, WIDTH - HALF_PLAYER_SIZE),
      Phaser.Math.Clamp(player.y + direction.y, HALF_PLAYER_SIZE, HEIGHT - HALF_PLAYER_SIZE),
    )

    if (time < this.nextPositionUpdate) return
    const x = Math.round(player.x)
    const y = Math.round(player.y)
    if (x === this.lastPosition?.x && y === this.lastPosition.y) return

    this.nextPositionUpdate = time + POSITION_INTERVAL_MS
    this.lastPosition = { x, y }
    this.onPosition(this.lastPosition)
  }
}

export function createMetaverseGame(parent: HTMLElement, onPosition: (position: Position) => void) {
  return new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: '#e5e7eb',
    scene: new MetaverseScene(onPosition),
  })
}
