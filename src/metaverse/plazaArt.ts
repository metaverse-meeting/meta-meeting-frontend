import Phaser from 'phaser'
import type { Interaction, Space } from './spaces'
import { PLAZA_PATHS, ROUND_COURT } from './roundPlaza'
import type { Facing } from './prototypeProtocol'

const PIXEL = 2
type Brush = (x: number, y: number, w: number, h: number, color: string) => void

function canvasBrush(scene: Phaser.Scene, key: string, width: number, height: number) {
  const texture = scene.textures.createCanvas(key, Math.ceil(width / PIXEL), Math.ceil(height / PIXEL))
  if (!texture) throw new Error(`Cannot create plaza texture: ${key}`)
  const ctx = texture.getContext()
  const paint: Brush = (x, y, w, h, color) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x / PIXEL), Math.round(y / PIXEL), Math.round(w / PIXEL), Math.round(h / PIXEL))
  }
  return { ctx, paint, finish: () => texture.refresh() }
}

function drawGround(scene: Phaser.Scene, space: Space, ground: 'round' | 'legacy' | 'campus', artwork?: string) {
  const { width, height, walkways, courtyard } = space
  const key = (space.sceneryHeight ? artwork : ground) + '-ground'
  if (scene.textures.exists(key)) return scene.add.image(0, 0, key).setOrigin(0).setScale(PIXEL).setDepth(-1)
  const { ctx, paint: p, finish } = canvasBrush(scene, key, width, height)
  p(0, 0, width, height, '#a8cb77')
  for (let y = 0; y < height; y += 16) {
    for (let x = 0; x < width; x += 16) {
      const hash = ((x * 73) ^ (y * 131) ^ (x * y)) >>> 4
      if (hash % 9 === 0) p(x, y, 16, 16, '#a4c774')
      if (hash % 5 === 0) {
        p(x + 4, y + 10, 6, 2, '#91b56a')
        p(x + 6, y + 6, 2, 4, '#91b56a')
      }
      if (hash % 23 === 0) {
        p(x + 8, y + 8, 2, 6, '#6d9e60')
        p(x + 6, y + 6, 6, 4, hash % 2 ? '#f6db84' : '#f0a696')
      }
    }
  }
  if (ground === 'round') {
    ctx.save()
    ctx.scale(1 / PIXEL, 1 / PIXEL)
    drawRoundCourt(ctx)
    ctx.restore()
    finish()
    return scene.add.image(0, 0, key).setOrigin(0).setScale(PIXEL).setDepth(-1)
  }
  for (const { x, y, width, height } of walkways) {
    p(x - 4, y - 4, width + 8, height + 8, '#c0a579')
    p(x - 2, y - 2, width + 4, height + 4, '#f8e2a6')
    p(x, y, width, height, '#e8cf99')
    for (let row = 0; row < height; row += 12) {
      p(x, y + row, width, 2, '#e0c58e')
      for (let col = row % 24 === 0 ? 12 : 4; col < width; col += 24) {
        p(x + col, y + row, 2, Math.min(12, height - row), '#e3c893')
      }
    }
  }
  const { x: left, y: top, width: courtWidth, height: courtHeight } = courtyard
  p(left + 12, top + 12, courtWidth - 24, courtHeight - 24, '#bca68e')
  p(left + 16, top + 16, courtWidth - 32, courtHeight - 32, '#e5d5bc')
  for (let y = top + 18; y <= top + courtHeight - 30; y += 16) {
    for (let x = left + 18; x <= left + courtWidth - 30; x += 16) {
      p(x, y, 14, 14, (x + y) % 32 ? '#f3e4cf' : '#ebdbc4')
      p(x, y, 14, 2, '#f8ead6')
    }
  }
  for (const x of [left + 26, left + courtWidth - 30]) {
    p(x - 5, top + 36, 16, courtHeight - 70, '#b9bc85')
    p(x - 3, top + 36, 12, courtHeight - 70, '#86ab69')
    for (let y = top + 40; y < top + courtHeight - 34; y += 14) p(x, y, 6, 4, y % 3 ? '#f6b39c' : '#f7dc85')
  }
  if (artwork && space.sceneryHeight) {
    const image = scene.textures.get(artwork).getSourceImage()
    if (image instanceof HTMLImageElement || image instanceof HTMLCanvasElement) drawCampusScenery(ctx, image, width, space.sceneryHeight)
  }
  finish()
  return scene.add.image(0, 0, key).setOrigin(0).setScale(PIXEL).setDepth(-1)
}

// 통행 영역 위쪽에 들어가는 캠퍼스 경관
function drawCampusScenery(ctx: CanvasRenderingContext2D, image: HTMLImageElement | HTMLCanvasElement, width: number, height: number) {
  const cropHeight = image.width * height / width
  const cropBottom = image.height * 0.69
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(image, 0, cropBottom - cropHeight, image.width, cropHeight, 0, 0, width / PIXEL, height / PIXEL)
  ctx.fillStyle = '#c4aa7f'
  ctx.fillRect(0, height / PIXEL - 2, width / PIXEL, 2)
}

// 원형 광장과 갈래길 배치
function drawRoundCourt(ctx: CanvasRenderingContext2D) {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [width, color] of [[54, '#b49a70'], [44, '#e8cf99']] as const) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    for (const [start, ...segments] of PLAZA_PATHS) {
      ctx.beginPath()
      ctx.moveTo(start.x, start.y)
      for (const point of segments) ctx.lineTo(point.x, point.y)
      ctx.stroke()
    }
  }

  const { x, y, radiusX, radiusY } = ROUND_COURT
  for (const [inset, color] of [[0, '#ad946f'], [5, '#f4e1bd'], [14, '#e8d4b1']] as const) {
    ctx.beginPath()
    ctx.ellipse(x, y, radiusX - inset, radiusY - inset, 0, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
}

function house(p: Brush, color: string) {
  p(6, 84, 148, 18, '#91aa68')
  p(12, 38, 124, 58, '#65564b')
  p(15, 38, 118, 54, '#e4c3a4')
  p(15, 46, 118, 11, '#bd927e')
  p(15, 86, 118, 6, '#c59c82')
  p(62, 56, 24, 36, '#75574b')
  p(66, 61, 16, 31, '#a57453')
  p(79, 76, 3, 3, '#f4d889')
  p(58, 92, 32, 5, '#a48e77')
  for (const x of [27, 101]) {
    p(x, 56, 21, 24, '#755c52')
    p(x + 3, 59, 15, 16, '#76a6aa')
    p(x + 3, 59, 15, 4, '#a8d1c9')
    p(x + 9, 59, 2, 16, '#e8d5ad')
    p(x - 2, 77, 25, 4, '#f7dec0')
    p(x, 81, 20, 4, '#75975b')
    p(x + 3, 79, 4, 4, '#f3ac90')
    p(x + 12, 79, 4, 4, '#f6cd74')
  }
  p(20, 4, 108, 46, '#66505b')
  p(10, 12, 128, 38, '#66505b')
  p(0, 23, 148, 27, '#66505b')
  p(24, 8, 100, 30, color)
  p(14, 16, 120, 25, color)
  p(4, 27, 140, 15, color)
  for (let y = 18; y < 43; y += 8) {
    const margin = y < 26 ? 16 : 6
    p(margin, y, 148 - 2 * margin, 2, '#64515a')
    for (let x = margin + (y % 3) * 4; x < 138 - margin; x += 18) p(x, y + 2, 2, 5, '#64515a')
  }
  p(25, 8, 98, 3, '#f6ceab')
  p(4, 42, 140, 5, '#8c6465')
  p(62, 23, 24, 16, '#faf0d4')
  p(66, 26, 16, 10, color)
  p(70, 28, 8, 6, '#faf0d4')
}

function tree(p: Brush) {
  p(0, 56, 52, 9, '#94b46a')
  p(22, 38, 10, 24, '#785744')
  p(26, 45, 4, 14, '#bc8256')
  p(10, 11, 34, 38, '#416f4f')
  p(4, 21, 46, 23, '#416f4f')
  p(17, 3, 20, 45, '#416f4f')
  p(10, 20, 34, 20, '#679857')
  p(15, 11, 27, 26, '#79a960')
  p(20, 6, 15, 21, '#8fbb63')
  p(10, 22, 19, 12, '#91b96a')
  p(17, 14, 11, 8, '#a7c875')
  p(31, 31, 12, 10, '#588652')
  p(23, 34, 7, 4, '#b1c779')
}

function fountain(p: Brush) {
  p(10, 64, 78, 11, '#bca88e')
  p(2, 21, 88, 41, '#687f81')
  p(10, 13, 72, 57, '#687f81')
  p(18, 7, 56, 67, '#687f81')
  p(6, 23, 80, 36, '#ebe1d1')
  p(13, 16, 66, 49, '#ebe1d1')
  p(20, 11, 52, 57, '#ebe1d1')
  p(12, 25, 68, 29, '#60b4bb')
  p(19, 20, 54, 41, '#60b4bb')
  p(24, 17, 44, 46, '#79c8c8')
  p(29, 25, 34, 26, '#4f9faa')
  p(38, 28, 16, 18, '#ece5d6')
  p(41, 12, 10, 24, '#96d6d1')
  p(43, 4, 6, 14, '#e7fcdf')
  p(35, 11, 6, 11, '#b8ede0')
  p(51, 11, 6, 11, '#b8ede0')
  p(27, 28, 8, 4, '#d2f9e8')
  p(59, 33, 9, 4, '#d2f9e8')
  p(33, 54, 26, 3, '#b8ede0')
}

function bench(p: Brush) {
  p(2, 4, 42, 18, '#8b6552')
  p(4, 5, 38, 4, '#d49f6a')
  p(4, 10, 38, 4, '#e6b97a')
  p(3, 15, 40, 4, '#c58c56')
  p(4, 18, 5, 7, '#715b49')
  p(37, 18, 5, 7, '#715b49')
}

// 광장 지면 및 장애물 텍스처 배치
export function renderSpace(scene: Phaser.Scene, space: Space, ground: 'round' | 'legacy' | 'campus', artwork?: string) {
  const objects: Phaser.GameObjects.GameObject[] = [drawGround(scene, space, ground, artwork)]
  for (const obstacle of space.obstacles) {
    const { kind, x, y, width, height } = obstacle
    if (space.sceneryHeight && y + height <= space.sceneryHeight) continue
    const key = `plaza-${kind}-${obstacle.color ?? ''}`
    if (!scene.textures.exists(key)) {
      const size = kind === 'tree' ? [54, 66] : kind === 'bench' ? [46, 26] : [width + 6, height]
      const { paint, finish } = canvasBrush(scene, key, size[0], size[1])
      switch (kind) {
        case 'house': house(paint, obstacle.color ?? '#d87863'); break
        case 'tree': tree(paint); break
        case 'fountain': fountain(paint); break
        case 'bench': bench(paint); break
      }
      finish()
    }
    const shiftX = kind === 'tree' ? -14 : kind === 'bench' ? -2 : 0
    const shiftY = kind === 'tree' ? -42 : kind === 'bench' ? -11 : 0
    objects.push(scene.add.image(x + shiftX, y + shiftY, key).setOrigin(0).setScale(PIXEL).setDepth(y + height))
  }
  const labels: { target: Interaction; marker: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }[] = []
  for (const target of space.interactions) {
    const color = Phaser.Display.Color.HexStringToColor(target.color).color
    const x = target.x
    const y = target.y
    const marker = scene.add.rectangle(x, y, 34, 22, color).setStrokeStyle(3, 0x344b45).setDepth(y)
    const label = scene.add.text(x, y + 16, target.name, {
      fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#fff8dc', backgroundColor: '#263c33',
      padding: { x: 4, y: 2 }, align: 'center', wordWrap: { width: 122, useAdvancedWrap: true },
    }).setOrigin(0.5, 0).setDepth(9999)
    objects.push(marker, scene.add.rectangle(x, y - 3, 24, 5, 0xffedbb).setDepth(y + 1), label)
    labels.push({ target, marker, label })
  }
  return { objects, labels }
}

// 방향별 정지 및 두 걸음 프레임
export function avatarTexture(scene: Phaser.Scene, color: string, facing: Facing, frame: number): string {
  const key = `avatar-${color}-${facing}-${frame}`
  if (scene.textures.exists(key)) return key
  const { paint: p, finish } = canvasBrush(scene, key, 32, 42)
  const side = facing === 'left' || facing === 'right'
  const x = facing === 'left' ? 2 : facing === 'right' ? -2 : 0
  const bob = frame === 2 ? 2 : 0
  p(4, 36, 24, 4, '#7c9371')
  p(8, 30, 6, frame === 1 ? 10 : 8, '#3b4053')
  p(18, 30, 6, frame === 2 ? 10 : 8, '#3b4053')
  p(6, 18 + bob, 20, 14, '#524559')
  p(8, 18 + bob, 16, 12, color)
  p(side && facing === 'left' ? 19 : 6, 22 + bob, 5, 7, '#eeb788')
  if (!side) p(23, 22 + bob, 4, 7, '#eeb788')
  p(6, 2 + bob, 20, 18, '#534050')
  p(8, bob, 16, 5, '#735361')
  if (facing === 'up') {
    p(8, 5 + bob, 16, 13, '#664951')
    p(10, 5 + bob, 5, 8, '#825f66')
  } else {
    p(8 + x, 7 + bob, 16, 11, '#f3c393')
    p(9 + x, 7 + bob, 14, 3, '#e4ac81')
    if (!side || facing === 'left') p(10 + x, 11 + bob, 2, 3, '#44384d')
    if (!side || facing === 'right') p(20 + x, 11 + bob, 2, 3, '#44384d')
    p(13 + x, 16 + bob, 6, 2, '#db9a77')
  }
  finish()
  return key
}
