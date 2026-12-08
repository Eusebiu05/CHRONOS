import RealityKit
import UIKit

final class SiegeWorld {
    let root = Entity()
    let avatar = Entity()

    private let arrival = Entity()
    private let defence = Entity()
    private let siege = Entity()
    private let dawn = Entity()
    private let light = DirectionalLight()
    private var currentAct = -1
    private var avatarIsMoving = false

    init() {
        root.name = "Scenă procedurală stilizată · nu este reconstrucție arheologică"
        buildTerrain()
        buildFortress()
        buildArrival()
        buildDefence()
        buildSiege()
        buildDawn()
        buildAvatar()
        addLight()
        root.scale = SIMD3<Float>(repeating: 0.001)
    }

    func setAct(_ act: StoryAct) {
        let next = act.stage.rawValue
        guard next != currentAct else { return }
        let previous = currentAct
        currentAct = next
        arrival.isEnabled = next == 0
        defence.isEnabled = next == 1
        siege.isEnabled = next == 2
        dawn.isEnabled = next == 3
        light.light.intensity = next == 2 ? 5200 : next == 3 ? 8800 : 6800

        if next == 0 {
            avatar.isEnabled = false
            avatar.scale = SIMD3<Float>(repeating: 0.001)
        } else if previous < 1 {
            avatar.isEnabled = true
            avatar.move(
                to: Transform(scale: .one, rotation: simd_quatf(angle: 0, axis: [0, 1, 0]), translation: [0, 0.07, 0]),
                relativeTo: avatar.parent,
                duration: 1.1,
                timingFunction: .easeInOut
            )
        }

        let reveal = Transform(scale: .one, rotation: simd_quatf(angle: 0, axis: [0, 1, 0]), translation: .zero)
        root.move(to: reveal, relativeTo: root.parent, duration: 0.9, timingFunction: .easeInOut)
        animateAvatar(isMoving: false)
    }

    func setScale(_ value: Float) {
        root.scale = SIMD3<Float>(repeating: value)
    }

    func setRotation(_ radians: Float) {
        root.orientation = simd_quatf(angle: radians, axis: [0, 1, 0])
    }

    func animateAvatar(isMoving: Bool) {
        guard avatarIsMoving != isMoving else { return }
        avatarIsMoving = isMoving
        let lift: Float = isMoving ? 0.035 : 0
        avatar.move(
            to: Transform(scale: .one, rotation: simd_quatf(angle: 0, axis: [0, 1, 0]), translation: SIMD3<Float>(0, 0.07 + lift, 0)),
            relativeTo: avatar.parent,
            duration: isMoving ? 0.18 : 0.28,
            timingFunction: .easeInOut
        )
    }

    private func buildTerrain() {
        root.addChild(makeBox("Podișul Bucovinei", size: [1.85, 0.06, 1.55], at: [0, -0.07, -0.40], color: UIColor(red: 0.23, green: 0.28, blue: 0.20, alpha: 1)))
        let hill = makeSphere("Movilă de pământ", radius: 1, at: [0, -0.01, -0.58], scale: [0.83, 0.15, 0.62], color: UIColor(red: 0.39, green: 0.34, blue: 0.23, alpha: 1))
        root.addChild(hill)
        root.addChild(makeBox("Drumul spre poartă", size: [0.22, 0.012, 0.77], at: [0, 0.018, 0.12], color: UIColor(red: 0.59, green: 0.49, blue: 0.33, alpha: 1)))
        root.addChild(makeBox("Șanțul cetății", size: [0.98, 0.018, 0.12], at: [0, 0.02, -0.25], color: UIColor(red: 0.11, green: 0.15, blue: 0.16, alpha: 1)))

        for index in 0..<18 {
            let x = Float(index % 6) * 0.31 - 0.77
            let z = Float(index / 6) * 0.42 - 0.12
            let shrub = makeSphere("Vegetație", radius: 0.07, at: [x, 0.04, z], scale: [1.25, 0.68, 0.92], color: UIColor(red: 0.21, green: 0.31, blue: 0.20, alpha: 1))
            root.addChild(shrub)
        }
    }

    private func buildFortress() {
        let stone = UIColor(red: 0.55, green: 0.53, blue: 0.46, alpha: 1)
        let shadowStone = UIColor(red: 0.36, green: 0.37, blue: 0.35, alpha: 1)
        let wallZ: Float = -0.91

        root.addChild(makeBox("Zidul de nord", size: [0.84, 0.33, 0.085], at: [0, 0.20, wallZ], color: stone, metallic: true))
        root.addChild(makeBox("Zid lateral stânga", size: [0.085, 0.31, 0.55], at: [-0.38, 0.19, -0.66], color: shadowStone, metallic: true))
        root.addChild(makeBox("Zid lateral dreapta", size: [0.085, 0.31, 0.55], at: [0.38, 0.19, -0.66], color: shadowStone, metallic: true))
        root.addChild(makeBox("Pragul porții", size: [0.34, 0.055, 0.12], at: [0, 0.055, wallZ + 0.05], color: stone, metallic: true))
        root.addChild(makeBox("Stâlpul porții stânga", size: [0.12, 0.36, 0.11], at: [-0.22, 0.21, wallZ + 0.015], color: stone, metallic: true))
        root.addChild(makeBox("Stâlpul porții dreapta", size: [0.12, 0.36, 0.11], at: [0.22, 0.21, wallZ + 0.015], color: stone, metallic: true))
        root.addChild(makeBox("Lintelul porții", size: [0.40, 0.09, 0.13], at: [0, 0.39, wallZ + 0.02], color: shadowStone, metallic: true))

        for x: Float in [-0.46, 0.46] {
            let tower = makeCylinder("Turn de colț", radius: 0.12, height: 0.46, at: [x, 0.26, wallZ], color: stone, metallic: true)
            root.addChild(tower)
            root.addChild(makeCylinder("Cornișă", radius: 0.14, height: 0.035, at: [x, 0.50, wallZ], color: UIColor(red: 0.65, green: 0.59, blue: 0.43, alpha: 1), metallic: true))
            let roof = makeCone("Acoperiș de turn", radius: 0.13, height: 0.20, at: [x, 0.62, wallZ], color: UIColor(red: 0.40, green: 0.20, blue: 0.17, alpha: 1))
            root.addChild(roof)
        }

        for index in 0..<8 {
            let x = Float(index) * 0.105 - 0.367
            root.addChild(makeBox("Crenel", size: [0.055, 0.065, 0.075], at: [x, 0.405, wallZ], color: stone, metallic: true))
        }
        for index in 0..<5 {
            let z = Float(index) * 0.12 - 0.86
            root.addChild(makeBox("Crenel lateral", size: [0.07, 0.06, 0.05], at: [-0.38, 0.38, z], color: stone, metallic: true))
            root.addChild(makeBox("Crenel lateral", size: [0.07, 0.06, 0.05], at: [0.38, 0.38, z], color: stone, metallic: true))
        }
    }

    private func buildArrival() {
        let glow = makeCylinder("Semn temporal", radius: 0.27, height: 0.012, at: [0, 0.025, 0], color: UIColor(red: 0.78, green: 0.52, blue: 0.25, alpha: 1), metallic: true)
        arrival.addChild(glow)
        arrival.addChild(makeBox("Drum din vale", size: [0.08, 0.018, 0.46], at: [0.10, 0.04, -0.34], color: UIColor(red: 0.69, green: 0.44, blue: 0.27, alpha: 1)))
        root.addChild(arrival)
    }

    private func buildDefence() {
        for x: Float in [-0.31, 0.31] {
            defence.addChild(makeBanner(at: [x, 0.52, -0.70], color: UIColor(red: 0.48, green: 0.16, blue: 0.15, alpha: 1)))
        }
        defence.addChild(makeBox("Poartă întărită", size: [0.17, 0.27, 0.035], at: [0, 0.19, -0.80], color: UIColor(red: 0.25, green: 0.20, blue: 0.16, alpha: 1)))
        root.addChild(defence)
    }

    private func buildSiege() {
        let canvas = UIColor(red: 0.42, green: 0.27, blue: 0.20, alpha: 1)
        for (x, z) in [(-0.67 as Float, -0.12 as Float), (0.67, -0.30), (-0.62, 0.40)] {
            let tent = makeCone("Cort de campanie", radius: 0.19, height: 0.30, at: [x, 0.16, z], color: canvas)
            siege.addChild(tent)
            siege.addChild(makeCylinder("Stâlp de cort", radius: 0.008, height: 0.34, at: [x, 0.17, z], color: UIColor(red: 0.65, green: 0.55, blue: 0.39, alpha: 1)))
        }

        for index in 0..<5 {
            let puff = makeSphere(
                "Fum stilizat",
                radius: 0.11,
                at: [Float(index % 2) * 0.07 - 0.03, 0.29 + Float(index) * 0.09, -0.18 - Float(index % 3) * 0.05],
                scale: [1.0 + Float(index) * 0.12, 0.8, 0.9],
                color: UIColor(red: 0.61, green: 0.58, blue: 0.50, alpha: 0.42)
            )
            siege.addChild(puff)
        }
        siege.addChild(makeCylinder("Vatră", radius: 0.09, height: 0.018, at: [0.66, 0.025, -0.02], color: UIColor(red: 0.66, green: 0.28, blue: 0.12, alpha: 1)))
        siege.addChild(makeSphere("Jar", radius: 0.04, at: [0.66, 0.06, -0.02], scale: [0.7, 1.4, 0.7], color: UIColor(red: 0.94, green: 0.52, blue: 0.14, alpha: 1), metallic: true))
        siege.isEnabled = false
        root.addChild(siege)
    }

    private func buildDawn() {
        dawn.addChild(makeBanner(at: [-0.31, 0.52, -0.70], color: UIColor(red: 0.58, green: 0.35, blue: 0.17, alpha: 1)))
        dawn.addChild(makeBanner(at: [0.31, 0.52, -0.70], color: UIColor(red: 0.58, green: 0.35, blue: 0.17, alpha: 1)))
        dawn.addChild(makeCylinder("Vatră stinsă", radius: 0.08, height: 0.015, at: [0.66, 0.025, -0.02], color: UIColor(red: 0.28, green: 0.24, blue: 0.19, alpha: 1)))
        dawn.isEnabled = false
        root.addChild(dawn)
    }

    private func buildAvatar() {
        let steel = UIColor(red: 0.60, green: 0.64, blue: 0.63, alpha: 1)
        let darkSteel = UIColor(red: 0.29, green: 0.34, blue: 0.35, alpha: 1)
        let cloak = UIColor(red: 0.43, green: 0.16, blue: 0.15, alpha: 1)
        let gold = UIColor(red: 0.78, green: 0.58, blue: 0.28, alpha: 1)

        avatar.name = "Străjer stilizat · personaj ficțional"
        avatar.scale = SIMD3<Float>(repeating: 0.001)
        avatar.isEnabled = false
        avatar.addChild(makeBox("Mantie", size: [0.31, 0.46, 0.075], at: [0, 0.14, -0.08], color: cloak))
        avatar.addChild(makeBox("Jambiere", size: [0.19, 0.15, 0.12], at: [0, 0.05, 0], color: darkSteel, metallic: true))
        avatar.addChild(makeBox("Platoșă", size: [0.23, 0.24, 0.14], at: [0, 0.30, 0.01], color: steel, metallic: true))
        avatar.addChild(makeBox("Brâu", size: [0.24, 0.035, 0.15], at: [0, 0.19, 0.01], color: gold, metallic: true))
        avatar.addChild(makeSphere("Cap", radius: 0.078, at: [0, 0.49, 0.015], color: UIColor(red: 0.65, green: 0.48, blue: 0.34, alpha: 1)))
        avatar.addChild(makeSphere("Coif", radius: 0.09, at: [0, 0.54, 0.005], scale: [1.08, 0.64, 1.05], color: darkSteel, metallic: true))
        avatar.addChild(makeCone("Vârf de coif", radius: 0.04, height: 0.10, at: [0, 0.62, -0.005], color: gold, metallic: true))
        avatar.addChild(makeBox("Vizieră", size: [0.13, 0.025, 0.085], at: [0, 0.50, 0.075], color: gold, metallic: true))
        avatar.addChild(makeBox("Scut", size: [0.17, 0.25, 0.045], at: [0.17, 0.29, 0.13], color: UIColor(red: 0.37, green: 0.22, blue: 0.14, alpha: 1), metallic: true))
        avatar.addChild(makeBox("Margine scut", size: [0.13, 0.012, 0.012], at: [0.17, 0.30, 0.158], color: gold, metallic: true))
        avatar.addChild(makeCylinder("Suliță", radius: 0.012, height: 0.55, at: [-0.20, 0.37, 0.02], color: UIColor(red: 0.42, green: 0.30, blue: 0.19, alpha: 1)))
        avatar.addChild(makeCone("Vârf de suliță", radius: 0.033, height: 0.09, at: [-0.20, 0.69, 0.02], color: steel, metallic: true))
        avatar.addChild(makeSphere("Bază de ancorare", radius: 0.16, at: [0, -0.005, 0], scale: [1.0, 0.045, 1.0], color: UIColor(red: 0.78, green: 0.58, blue: 0.28, alpha: 0.78), metallic: true))
    }

    private func addLight() {
        light.light.intensity = 6800
        light.light.color = UIColor(red: 1.0, green: 0.83, blue: 0.62, alpha: 1)
        light.position = [-1.4, 2.5, 1.8]
        light.look(at: [0, 0, -0.3], from: light.position, relativeTo: nil)
        root.addChild(light)
    }

    private func makeBanner(at position: SIMD3<Float>, color: UIColor) -> Entity {
        let group = Entity()
        group.addChild(makeCylinder("Catarg", radius: 0.009, height: 0.49, at: [0, 0, 0], color: UIColor(red: 0.43, green: 0.31, blue: 0.19, alpha: 1)))
        group.addChild(makeBox("Pânză", size: [0.15, 0.10, 0.012], at: [0.065, 0.13, 0], color: color))
        group.position = position
        return group
    }

    private func makeBox(_ name: String, size: SIMD3<Float>, at position: SIMD3<Float>, color: UIColor, metallic: Bool = false) -> ModelEntity {
        let entity = ModelEntity(mesh: .generateBox(size: size), materials: [SimpleMaterial(color: color, isMetallic: metallic)])
        entity.name = name
        entity.position = position
        return entity
    }

    private func makeSphere(_ name: String, radius: Float, at position: SIMD3<Float>, scale: SIMD3<Float> = .one, color: UIColor, metallic: Bool = false) -> ModelEntity {
        let entity = ModelEntity(mesh: .generateSphere(radius: radius), materials: [SimpleMaterial(color: color, isMetallic: metallic)])
        entity.name = name
        entity.position = position
        entity.scale = scale
        return entity
    }

    private func makeCylinder(_ name: String, radius: Float, height: Float, at position: SIMD3<Float>, color: UIColor, metallic: Bool = false) -> ModelEntity {
        let mesh: MeshResource
        if #available(iOS 18.0, *) {
            mesh = .generateCylinder(height: height, radius: radius)
        } else {
            mesh = .generateBox(size: [radius * 2, height, radius * 2])
        }
        let entity = ModelEntity(mesh: mesh, materials: [SimpleMaterial(color: color, isMetallic: metallic)])
        entity.name = name
        entity.position = position
        return entity
    }

    private func makeCone(_ name: String, radius: Float, height: Float, at position: SIMD3<Float>, color: UIColor, metallic: Bool = false) -> ModelEntity {
        let mesh: MeshResource
        if #available(iOS 18.0, *) {
            mesh = .generateCone(height: height, radius: radius)
        } else {
            mesh = .generateBox(size: [radius * 2, height, radius * 2])
        }
        let entity = ModelEntity(mesh: mesh, materials: [SimpleMaterial(color: color, isMetallic: metallic)])
        entity.name = name
        entity.position = position
        return entity
    }
}
