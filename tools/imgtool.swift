// Small image helper for the I Spy table. Build once:
//   swiftc -O tools/imgtool.swift -o tools/imgtool
//
// usage:
//   imgtool sample <img> <x> <y> <size>
//       average hex color of a square (x, y from the top-left)
//   imgtool cutout <in> <out.png> [tolerance]
//       flood-fill the near-WHITE background in from the edges (product photos)
//   imgtool cutout-bg <in> <out.png> <tolerance> [global]
//       same, but the background color is sampled from the image corners,
//       so it works on a cream table too. "global" also removes background
//       trapped inside the object (e.g. inside a camera strap loop).
//       Or pass seed:x,y (crop coordinates) to clear just one trapped area.
//   imgtool polygon <in> <out.png> x,y x,y x,y ...
//       keep only what's inside the polygon (for objects too close in color
//       to the background, like a pink notebook on cream)
//   imgtool ellipse <in> <out.png> cx cy rx ry
//       keep only what's inside an oval (a ball of yarn)
//   imgtool erode <in.png> <out.png> <px> [light:N]
//       clean up a cutout's edge: remove pixels within <px> of the transparent
//       area. With light:N, only remove pale ones there (every channel >= N),
//       which strips a light background halo without thinning dark edges.
import Foundation
import AppKit
import ImageIO
import UniformTypeIdentifiers

struct RGBA { var d: [UInt8]; let w: Int; let h: Int }

func load(_ path: String) -> RGBA {
    guard let img = NSImage(contentsOfFile: path),
          let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { fatalError("cannot load \(path)") }
    let w = cg.width, h = cg.height
    var d = [UInt8](repeating: 0, count: w * h * 4)
    let ctx = CGContext(data: &d, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
    return RGBA(d: d, w: w, h: h)
}

// Clear background pixels, soften the edge, crop to what's left, save PNG.
func save(_ img: inout RGBA, bg: [Bool], to path: String) {
    let w = img.w, h = img.h
    var minX = w, minY = h, maxX = 0, maxY = 0
    for y in 0..<h { for x in 0..<w {
        let p = y * w + x, i = p * 4
        if bg[p] { for k in 0..<4 { img.d[i + k] = 0 }; continue }
        var edge = false
        if x > 0 && bg[p - 1] { edge = true }; if x < w - 1 && bg[p + 1] { edge = true }
        if y > 0 && bg[p - w] { edge = true }; if y < h - 1 && bg[p + w] { edge = true }
        if edge { for k in 0..<4 { img.d[i + k] = UInt8(Double(img.d[i + k]) * 0.55) } }
        minX = min(minX, x); maxX = max(maxX, x); minY = min(minY, y); maxY = max(maxY, y)
    }}
    let ctx = CGContext(data: &img.d, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let crop = ctx.makeImage()!.cropping(to: CGRect(x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1))!
    let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dest, crop, nil)
    CGImageDestinationFinalize(dest)
    print("wrote \(path) \(crop.width)x\(crop.height)")
}

func floodFromEdges(_ img: RGBA, seeds: [Int] = [], isBG: (Int) -> Bool) -> [Bool] {
    let w = img.w, h = img.h
    var bg = [Bool](repeating: false, count: w * h)
    var stack: [Int] = seeds
    for x in 0..<w { stack.append(x); stack.append((h - 1) * w + x) }
    for y in 0..<h { stack.append(y * w); stack.append(y * w + w - 1) }
    while let p = stack.popLast() {
        if bg[p] || !isBG(p) { continue }
        bg[p] = true
        let x = p % w, y = p / w
        if x > 0 { stack.append(p - 1) }; if x < w - 1 { stack.append(p + 1) }
        if y > 0 { stack.append(p - w) }; if y < h - 1 { stack.append(p + w) }
    }
    return bg
}

let args = CommandLine.arguments
switch args[1] {
case "sample":
    let img = load(args[2])
    let x = Int(args[3])!, y = Int(args[4])!, s = Int(args[5])!
    var r = 0, g = 0, b = 0, n = 0
    for yy in y..<(y + s) { for xx in x..<(x + s) {
        let i = (yy * img.w + xx) * 4; r += Int(img.d[i]); g += Int(img.d[i+1]); b += Int(img.d[i+2]); n += 1
    } }
    print(String(format: "#%02x%02x%02x", r / n, g / n, b / n))

case "cutout":
    var img = load(args[2])
    let tol = args.count > 4 ? Int(args[4])! : 28
    let bg = floodFromEdges(img) { p in
        let i = p * 4
        return max(255 - Int(img.d[i]), 255 - Int(img.d[i+1]), 255 - Int(img.d[i+2])) <= tol
    }
    save(&img, bg: bg, to: args[3])

case "cutout-bg":
    var img = load(args[2])
    let tol = Int(args[4])!
    let global = args.dropFirst(5).contains("global")
    // extra flood starting points for background trapped inside the object: seed:x,y
    let seeds = args.dropFirst(5).filter { $0.hasPrefix("seed:") }.map { a -> Int in
        let v = a.dropFirst(5).split(separator: ",").map { Int($0)! }; return v[1] * img.w + v[0]
    }
    // background color = average of the four 12x12 corners
    var c = [0, 0, 0], n = 0
    for (cx, cy) in [(0, 0), (img.w - 12, 0), (0, img.h - 12), (img.w - 12, img.h - 12)] {
        for y in cy..<(cy + 12) { for x in cx..<(cx + 12) {
            let i = (y * img.w + x) * 4; c[0] += Int(img.d[i]); c[1] += Int(img.d[i+1]); c[2] += Int(img.d[i+2]); n += 1
        } }
    }
    c = c.map { $0 / n }
    print(String(format: "background #%02x%02x%02x", c[0], c[1], c[2]))
    let near: (Int) -> Bool = { p in
        let i = p * 4
        return max(abs(Int(img.d[i]) - c[0]), abs(Int(img.d[i+1]) - c[1]), abs(Int(img.d[i+2]) - c[2])) <= tol
    }
    let bg = global ? (0..<(img.w * img.h)).map(near) : floodFromEdges(img, seeds: seeds, isBG: near)
    save(&img, bg: bg, to: args[3])

case "polygon":
    var img = load(args[2])
    let pts = args[4...].map { s -> CGPoint in
        let v = s.split(separator: ",").map { Double($0)! }; return CGPoint(x: v[0], y: v[1])
    }
    let path = CGMutablePath(); path.addLines(between: pts); path.closeSubpath()
    var bg = [Bool](repeating: true, count: img.w * img.h)
    for y in 0..<img.h { for x in 0..<img.w {
        if path.contains(CGPoint(x: Double(x) + 0.5, y: Double(y) + 0.5)) { bg[y * img.w + x] = false }
    }}
    save(&img, bg: bg, to: args[3])

case "ellipse":
    // imgtool ellipse <in> <out.png> cx cy rx ry  -> keep only what's inside the oval
    var img = load(args[2])
    let cx = Double(args[4])!, cy = Double(args[5])!, rx = Double(args[6])!, ry = Double(args[7])!
    var bg = [Bool](repeating: true, count: img.w * img.h)
    for y in 0..<img.h { for x in 0..<img.w {
        let dx = (Double(x) - cx) / rx, dy = (Double(y) - cy) / ry
        if dx * dx + dy * dy <= 1 && img.d[(y * img.w + x) * 4 + 3] > 0 { bg[y * img.w + x] = false }
    }}
    save(&img, bg: bg, to: args[3])

case "erode":
    var img = load(args[2])
    let r = Int(args[4])!
    let light = args.dropFirst(5).first { $0.hasPrefix("light:") }.map { Int($0.dropFirst(6))! }
    let w = img.w, h = img.h
    let clear = (0..<(w * h)).map { img.d[$0 * 4 + 3] < 8 }
    var bg = clear
    for y in 0..<h { for x in 0..<w {
        let p = y * w + x
        if clear[p] { continue }
        var nearClear = false
        outer: for dy in -r...r { for dx in -r...r {
            let xx = x + dx, yy = y + dy
            if xx < 0 || yy < 0 || xx >= w || yy >= h || dx * dx + dy * dy > r * r { continue }
            if clear[yy * w + xx] { nearClear = true; break outer }
        } }
        if !nearClear { continue }
        if let n = light {
            let i = p * 4, a = max(Int(img.d[i + 3]), 1)
            let rgb = (0..<3).map { min(255, Int(img.d[i + $0]) * 255 / a) }   // un-premultiply
            if rgb.min()! >= n { bg[p] = true }
        } else { bg[p] = true }
    }}
    save(&img, bg: bg, to: args[3])

default:
    print("unknown command")
}
