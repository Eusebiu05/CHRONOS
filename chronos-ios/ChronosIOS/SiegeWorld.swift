import RealityKit
import UIKit

@MainActor
final class SiegeWorld {
    enum AvatarMode: Equatable {
        case virtual
        case robot
    }

    let root = Entity()
    let avatar = Entity()
    private let avatarPose = Entity()

    private let arrival = Entity()
    private let defence = Entity()
    private let siege = Entity()
    private let dawn = Entity()
    private let light = DirectionalLight()
    private var meshCache: [String: MeshResource] = [:]
    private var materialCache: [String: SimpleMaterial] = [:]
    private var currentAct = -1
    private var avatarMode: AvatarMode = .virtual
    private var avatarIsMoving = false
    private var idleAnimation: Task<Void, Never>?
    private var allowsMotion: Bool

    init(animationsEnabled: Bool = true) {
        allowsMotion = animationsEnabled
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
        if animationsEnabled { startIdleAnimation() }
    }

    deinit {
        idleAnimation?.cancel()
    }

    func stopIdleAnimation() {
        idleAnimation?.cancel()
        idleAnimation = nil
    }

    func setMotionEnabled(_ enabled: Bool) {
        guard allowsMotion != enabled else { return }
        allowsMotion = enabled
        if enabled {
            startIdleAnimation()
        } else {
            stopIdleAnimation()
            avatarPose.transform = .identity
        }
    }

    func setAct(_ act: StoryAct) {
        let next = act.stage.rawValue
        guard next != currentAct else { return }
        let previous = currentAct
        currentAct = next

        transition(arrival, isVisible: next == 0, animate: previous >= 0 && allowsMotion)
        transition(defence, isVisible: next == 1, animate: previous >= 0 && allowsMotion)
        transition(siege, isVisible: next == 2, animate: previous >= 0 && allowsMotion)
        transition(dawn, isVisible: next == 3, animate: previous >= 0 && allowsMotion)

        switch next {
        case 0:
            light.light.color = UIColor(red: 0.78, green: 0.82, blue: 0.84, alpha: 1)
            light.light.intensity = 6200
        case 1:
            light.light.color = UIColor(red: 0.94, green: 0.83, blue: 0.66, alpha: 1)
            light.light.intensity = 7000
        case 2:
            light.light.color = UIColor(red: 0.98, green: 0.56, blue: 0.34, alpha: 1)
            light.light.intensity = 4900
        default:
            light.light.color = UIColor(red: 1, green: 0.82, blue: 0.56, alpha: 1)
            light.light.intensity = 8500
        }

        avatar.isEnabled = true
        if avatarMode == .virtual {
            moveVirtualAvatar(for: next)
        } else if allowsMotion {
            avatar.move(
                to: Transform(scale: .one, rotation: simd_quatf(angle: 0, axis: [0, 1, 0]), translation: [0, 0.07, 0]),
                relativeTo: avatar.parent,
                duration: 0.7,
                timingFunction: .easeInOut
            )
        } else {
            avatar.transform = Transform(scale: .one, rotation: simd_quatf(angle: 0, axis: [0, 1, 0]), translation: [0, 0.07, 0])
        }
    }

    private func transition(_ layer: Entity, isVisible: Bool, animate: Bool) {
        guard isVisible else {
            layer.isEnabled = false
            layer.scale = .one
            return
        }
        layer.isEnabled = true
        guard animate else { return }
        let final = Transform(scale: .one, rotation: layer.orientation, translation: layer.position)
        layer.scale = SIMD3<Float>(repeating: 0.001)
        layer.move(to: final, relativeTo: root, duration: 0.65, timingFunction: .easeInOut)
    }

    func setScale(_ value: Float, animated: Bool = false) {
        guard value.isFinite, value > 0 else { return }
        let clampedValue = min(max(value, 0.45), 1.8)
        let target = Transform(
            scale: SIMD3<Float>(repeating: clampedValue),
            rotation: root.orientation,
            translation: [0, 0.10 * clampedValue, 0]
        )
        if animated && allowsMotion {
            root.scale = SIMD3<Float>(repeating: 0.001)
            root.position.y = target.translation.y
            root.move(to: target, relativeTo: root.parent, duration: 1.15, timingFunction: .easeInOut)
        } else {
            root.scale = target.scale
            root.position = target.translation
        }
    }

    func setRotation(_ radians: Float) {
        guard radians.isFinite else { return }
        root.orientation = simd_quatf(angle: radians, axis: [0, 1, 0])
    }

    func animateAvatar(isMoving: Bool) {
        guard avatarMode == .robot else { return }
        guard avatarIsMoving != isMoving else { return }
        avatarIsMoving = isMoving
        let lift: Float = isMoving ? 0.035 : 0
        let target = Transform(scale: .one, rotation: simd_quatf(angle: 0, axis: [0, 1, 0]), translation: SIMD3<Float>(0, 0.07 + lift, 0))
        if allowsMotion {
            avatar.move(to: target, relativeTo: avatar.parent, duration: isMoving ? 0.18 : 0.28, timingFunction: .easeInOut)
        } else {
            avatar.transform = target
        }
    }

    func setAvatarMode(_ mode: AvatarMode, act: StoryAct?) {
        avatarMode = mode
        avatarIsMoving = false
        avatar.isEnabled = true
        if mode == .virtual {
            moveVirtualAvatar(for: act?.id ?? max(currentAct, 0))
        } else {
            avatar.position = [0, 0.07, 0]
            avatar.orientation = simd_quatf(angle: 0, axis: [0, 1, 0])
        }
    }

    private func moveVirtualAvatar(for actIndex: Int) {
        let destination: SIMD3<Float>
        let heading: Float
        switch actIndex {
        case 0:
            destination = [0.08, -0.04, 0.28]
            heading = .pi
        case 1:
            destination = [0, -0.04, -0.66]
            heading = 0
        case 2:
            destination = [0.58, -0.04, -0.20]
            heading = -.pi / 2
        default:
            destination = [0, -0.04, -0.43]
            heading = .pi
        }
        let silhouette: Float = actIndex == 0 ? 0.62 : 1
        avatar.isEnabled = true
        let target = Transform(scale: SIMD3<Float>(repeating: silhouette), rotation: simd_quatf(angle: heading, axis: [0, 1, 0]), translation: destination)
        if allowsMotion {
            avatar.move(to: target, relativeTo: avatar.parent, duration: 1.4, timingFunction: .easeInOut)
        } else {
            avatar.transform = target
        }
    }

    private func buildTerrain() {
        root.addChild(makeBox("Taluz de piatră", size: [1.96, 0.10, 1.67], at: [0, -0.085, -0.40], color: UIColor(red: 0.20, green: 0.23, blue: 0.22, alpha: 1)))
        root.addChild(makeBox("Podișul Bucovinei", size: [1.87, 0.06, 1.57], at: [0, -0.07, -0.40], color: UIColor(red: 0.31, green: 0.34, blue: 0.25, alpha: 1)))
        root.addChild(makeBox("Strat de pământ", size: [1.84, 0.018, 1.54], at: [0, -0.028, -0.40], color: UIColor(red: 0.40, green: 0.35, blue: 0.26, alpha: 1)))

        for (x, z, width, depth) in [
            (-0.62 as Float, -0.70 as Float, 0.47 as Float, 0.32 as Float),
            (0.64, -0.78, 0.42, 0.28),
            (-0.56, 0.04, 0.34, 0.28),
            (0.60, 0.22, 0.42, 0.25)
        ] {
            root.addChild(makeSphere(
                "Colină împădurită",
                radius: 1,
                at: [x, 0.005, z],
                scale: [width, 0.10, depth],
                color: UIColor(red: 0.38, green: 0.39, blue: 0.29, alpha: 1)
            ))
        }

        root.addChild(makeBox("Drumul de acces", size: [0.25, 0.018, 0.78], at: [0, 0.016, -0.02], color: UIColor(red: 0.58, green: 0.46, blue: 0.32, alpha: 1)))
        for index in 0..<10 {
            let z = 0.31 - Float(index) * 0.071
            let offset = Float((index % 3) - 1) * 0.025
            let stone = makeBox(
                "Pavaj de drum",
                size: [0.13 + Float(index % 2) * 0.025, 0.018, 0.052],
                at: [offset, 0.031, z],
                color: index.isMultiple(of: 2)
                    ? UIColor(red: 0.68, green: 0.56, blue: 0.39, alpha: 1)
                    : UIColor(red: 0.54, green: 0.45, blue: 0.34, alpha: 1)
            )
            stone.orientation = simd_quatf(angle: Float(index % 3 - 1) * 0.06, axis: [0, 1, 0])
            root.addChild(stone)
        }

        root.addChild(makeBox("Șanțul cetății", size: [1.04, 0.012, 0.13], at: [0, 0.008, -0.39], color: UIColor(red: 0.12, green: 0.17, blue: 0.19, alpha: 1)))
        root.addChild(makeBox("Pod de lemn", size: [0.24, 0.035, 0.31], at: [0, 0.052, -0.37], color: UIColor(red: 0.37, green: 0.24, blue: 0.15, alpha: 1)))
        for index in 0..<6 {
            let z = -0.51 + Float(index) * 0.055
            root.addChild(makeBox("Scândură de pod", size: [0.23, 0.012, 0.018], at: [0, 0.073, z], color: UIColor(red: 0.63, green: 0.43, blue: 0.25, alpha: 1)))
        }
        for x: Float in [-0.12, 0.12] {
            root.addChild(makeBox("Grindă de pod", size: [0.025, 0.035, 0.32], at: [x, 0.077, -0.37], color: UIColor(red: 0.29, green: 0.19, blue: 0.13, alpha: 1)))
        }

        for (index, location) in [
            SIMD3<Float>(-0.77, 0.02, -0.18), [-0.77, 0.02, 0.24],
            [0.76, 0.02, -0.07], [0.75, 0.02, 0.29],
            [-0.72, 0.02, -0.89], [0.72, 0.02, -0.94]
        ].enumerated() {
            let green = index.isMultiple(of: 2)
                ? UIColor(red: 0.25, green: 0.37, blue: 0.25, alpha: 1)
                : UIColor(red: 0.34, green: 0.40, blue: 0.27, alpha: 1)
            root.addChild(makeTree(at: location, height: 0.34 + Float(index % 3) * 0.06, canopy: green))
        }

        for index in 0..<12 {
            let x = Float(index % 6) * 0.23 - 0.57
            let z: Float = index < 6 ? -0.20 : 0.15
            let shrub = makeSphere("Desiș de vale", radius: 0.055, at: [x, 0.025 as Float, z], scale: [1.2, 0.8, 0.9], color: UIColor(red: 0.23, green: 0.34, blue: 0.22, alpha: 1))
            root.addChild(shrub)
        }
    }

    private func buildFortress() {
        let stone = UIColor(red: 0.57, green: 0.55, blue: 0.49, alpha: 1)
        let shadedStone = UIColor(red: 0.39, green: 0.41, blue: 0.39, alpha: 1)
        let capStone = UIColor(red: 0.70, green: 0.64, blue: 0.51, alpha: 1)
        let northZ: Float = -0.99
        let southZ: Float = -0.53

        root.addChild(makeBox("Zidul de nord", size: [0.86, 0.35, 0.10], at: [0, 0.20, northZ], color: stone))
        root.addChild(makeBox("Coronament nordic", size: [0.91, 0.045, 0.13], at: [0, 0.40, northZ], color: capStone))
        root.addChild(makeBox("Zid lateral stânga", size: [0.10, 0.32, 0.52], at: [-0.40, 0.18, -0.76], color: shadedStone))
        root.addChild(makeBox("Zid lateral dreapta", size: [0.10, 0.32, 0.52], at: [0.40, 0.18, -0.76], color: shadedStone))
        for x: Float in [-0.37, 0.37] {
            root.addChild(makeBox("Zid de sud", size: [0.43, 0.31, 0.09], at: [x, 0.17, southZ], color: stone))
            root.addChild(makeBox("Coronament de sud", size: [0.46, 0.04, 0.12], at: [x, 0.35, southZ], color: capStone))
        }

        for z: Float in [-0.62, -0.82] {
            for x: Float in [-0.34, 0.34] {
                root.addChild(makeBox("Contrafort", size: [0.12, 0.39, 0.11], at: [x, 0.21, z], color: shadedStone))
            }
        }

        root.addChild(makeBox("Pragul porții", size: [0.34, 0.06, 0.13], at: [0, 0.045, southZ], color: capStone))
        root.addChild(makeBox("Stâlpul porții stânga", size: [0.12, 0.40, 0.13], at: [-0.20, 0.21, southZ], color: capStone))
        root.addChild(makeBox("Stâlpul porții dreapta", size: [0.12, 0.40, 0.13], at: [0.20, 0.21, southZ], color: capStone))
        root.addChild(makeBox("Lintelul porții", size: [0.42, 0.09, 0.15], at: [0, 0.43, southZ], color: shadedStone))
        root.addChild(makeBox("Foi de stejar", size: [0.26, 0.28, 0.045], at: [0, 0.18, southZ + 0.055], color: UIColor(red: 0.31, green: 0.22, blue: 0.16, alpha: 1)))
        for x: Float in [-0.075, 0, 0.075] {
            root.addChild(makeBox("Fâșie de fier a porții", size: [0.012, 0.27, 0.009], at: [x, 0.18, southZ + 0.081], color: shadedStone, metallic: true))
        }

        for (x, z) in [(-0.49 as Float, northZ), (0.49, northZ), (-0.49, southZ), (0.49, southZ)] {
            let tower = makeCylinder("Turn de colț", radius: 0.125, height: 0.48, at: [x, 0.25, z], color: stone)
            root.addChild(tower)
            root.addChild(makeCylinder("Cornișă crenelată", radius: 0.146, height: 0.045, at: [x, 0.50, z], color: capStone))
            root.addChild(makeCone("Acoperiș de turn", radius: 0.142, height: 0.22, at: [x, 0.63, z], color: UIColor(red: 0.42, green: 0.23, blue: 0.20, alpha: 1)))
        }

        for index in 0..<9 {
            let x = Float(index) * 0.095 - 0.38
            root.addChild(makeBox("Crenel nordic", size: [0.055, 0.065, 0.07], at: [x, 0.43, northZ], color: stone))
        }
        for index in 0..<5 {
            let z = Float(index) * 0.105 - 0.96
            root.addChild(makeBox("Crenel lateral", size: [0.065, 0.06, 0.055], at: [-0.40, 0.37, z], color: stone))
            root.addChild(makeBox("Crenel lateral", size: [0.065, 0.06, 0.055], at: [0.40, 0.37, z], color: stone))
        }

        let hall = makeBox("Sala străjii", size: [0.34, 0.25, 0.27], at: [0.02, 0.14, -0.76], color: UIColor(red: 0.50, green: 0.38, blue: 0.27, alpha: 1))
        root.addChild(hall)
        root.addChild(makeCone("Acoperișul sălii", radius: 0.29, height: 0.22, at: [0.02, 0.37, -0.76], color: UIColor(red: 0.39, green: 0.22, blue: 0.18, alpha: 1)))
        root.addChild(makeBox("Ușa sălii", size: [0.07, 0.14, 0.02], at: [0.02, 0.07, -0.618], color: UIColor(red: 0.24, green: 0.18, blue: 0.13, alpha: 1)))
        root.addChild(makeCylinder("Fântână de curte", radius: 0.085, height: 0.09, at: [0.25, 0.035, -0.70], color: shadedStone))
        root.addChild(makeCylinder("Margine fântână", radius: 0.097, height: 0.025, at: [0.25, 0.09, -0.70], color: capStone))
    }

    private func buildArrival() {
        let glow = makeCylinder("Semn temporal", radius: 0.24, height: 0.012, at: [0, 0.025, 0.08], color: UIColor(red: 0.80, green: 0.60, blue: 0.32, alpha: 1), metallic: true)
        arrival.addChild(glow)
        arrival.addChild(makeCylinder("Inel de lumină", radius: 0.31, height: 0.006, at: [0, 0.032, 0.08], color: UIColor(red: 0.66, green: 0.45, blue: 0.26, alpha: 0.58), metallic: true))
        arrival.addChild(makeBox("Drum din vale", size: [0.08, 0.018, 0.46], at: [0.10, 0.04, -0.34], color: UIColor(red: 0.69, green: 0.44, blue: 0.27, alpha: 1)))
        arrival.addChild(makeBanner(at: [-0.20, 0.02, 0.20], color: UIColor(red: 0.70, green: 0.47, blue: 0.23, alpha: 1)))
        arrival.addChild(makeBanner(at: [0.20, 0.02, -0.12], color: UIColor(red: 0.70, green: 0.47, blue: 0.23, alpha: 1)))
        root.addChild(arrival)
    }

    private func buildDefence() {
        for x: Float in [-0.31, 0.31] {
            defence.addChild(makeBanner(at: [x, 0.52, -0.69], color: UIColor(red: 0.52, green: 0.16, blue: 0.15, alpha: 1)))
        }
        defence.addChild(makeBox("Poartă întărită", size: [0.17, 0.27, 0.035], at: [0, 0.19, -0.475], color: UIColor(red: 0.25, green: 0.20, blue: 0.16, alpha: 1)))
        for y: Float in [0.12, 0.21, 0.29] {
            defence.addChild(makeBox("Traversă de stejar", size: [0.19, 0.018, 0.014], at: [0, y, -0.452], color: UIColor(red: 0.58, green: 0.37, blue: 0.21, alpha: 1)))
        }
        defence.addChild(makeBox("Palisadă interioară", size: [0.48, 0.10, 0.045], at: [0, 0.11, -0.59], color: UIColor(red: 0.40, green: 0.28, blue: 0.19, alpha: 1)))
        defence.addChild(makeTorch(at: [-0.31, 0.36, -0.51], lit: true))
        defence.addChild(makeTorch(at: [0.31, 0.36, -0.51], lit: true))
        for x: Float in [-0.28, 0.28] {
            defence.addChild(makeBox("Scut de strajă", size: [0.12, 0.17, 0.035], at: [x, 0.13, -0.63], color: UIColor(red: 0.44, green: 0.23, blue: 0.17, alpha: 1), metallic: true))
            defence.addChild(makeCylinder("Suport de sulițe", radius: 0.018, height: 0.26, at: [x, 0.16, -0.57], color: UIColor(red: 0.48, green: 0.35, blue: 0.23, alpha: 1)))
        }
        root.addChild(defence)
    }

    private func buildSiege() {
        let canvas = UIColor(red: 0.43, green: 0.29, blue: 0.22, alpha: 1)
        for (x, z) in [(-0.68 as Float, -0.14 as Float), (0.68, -0.28), (-0.63, 0.37)] {
            let tent = makeCone("Cort de campanie", radius: 0.18, height: 0.30, at: [x, 0.15, z], color: canvas)
            siege.addChild(tent)
            siege.addChild(makeCylinder("Stâlp de cort", radius: 0.008, height: 0.33, at: [x, 0.16, z], color: UIColor(red: 0.65, green: 0.55, blue: 0.39, alpha: 1)))
            siege.addChild(makeBox("Deschidere de cort", size: [0.07, 0.11, 0.012], at: [x, 0.06, z + 0.13], color: UIColor(red: 0.23, green: 0.18, blue: 0.15, alpha: 1)))
        }

        for index in 0..<5 {
            let puff = makeSphere(
                "Fum stilizat",
                radius: 0.11,
                at: [Float(index % 2) * 0.07 - 0.03, 0.29 + Float(index) * 0.09, -0.18 - Float(index % 3) * 0.05],
                scale: [1.0 + Float(index) * 0.12, 0.8, 0.9],
                color: UIColor(red: 0.67, green: 0.64, blue: 0.57, alpha: 0.38)
            )
            siege.addChild(puff)
        }

        let ladder = Entity()
        ladder.name = "Scară de asediu · decor procedural"
        ladder.position = [0.55, 0.24, -0.49]
        ladder.orientation = simd_quatf(angle: 0.34, axis: [1, 0, 0])
        for x: Float in [-0.095, 0.095] {
            ladder.addChild(makeBox("Montant de scară", size: [0.025, 0.64, 0.025], at: [x, 0, 0], color: UIColor(red: 0.40, green: 0.28, blue: 0.18, alpha: 1)))
        }
        for index in 0..<8 {
            ladder.addChild(makeBox("Trepte de scară", size: [0.21, 0.018, 0.025], at: [0, -0.28 + Float(index) * 0.08, 0], color: UIColor(red: 0.59, green: 0.41, blue: 0.26, alpha: 1)))
        }
        siege.addChild(ladder)

        let ram = Entity()
        ram.name = "Berbec de asediu · decor procedural"
        ram.position = [-0.61, 0.09, -0.33]
        ram.addChild(makeBox("Cadru de berbec", size: [0.40, 0.16, 0.20], at: [0, 0.08, 0], color: UIColor(red: 0.39, green: 0.28, blue: 0.20, alpha: 1)))
        ram.addChild(makeCone("Acoperiș de protecție", radius: 0.24, height: 0.14, at: [0, 0.22, 0], color: canvas))
        ram.addChild(makeCylinder("Bârna berbecului", radius: 0.035, height: 0.46, at: [0.22, 0.10, 0], color: UIColor(red: 0.56, green: 0.40, blue: 0.26, alpha: 1)))
        for z: Float in [-0.12, 0.12] {
            let wheel = makeCylinder("Roată de berbec", radius: 0.085, height: 0.035, at: [-0.10, 0.015, z], color: UIColor(red: 0.27, green: 0.21, blue: 0.16, alpha: 1))
            wheel.orientation = simd_quatf(angle: .pi / 2, axis: [1, 0, 0])
            ram.addChild(wheel)
        }
        siege.addChild(ram)

        siege.addChild(makeTorch(at: [0.58, 0.03, -0.01], lit: true))
        siege.addChild(makeCylinder("Vatră", radius: 0.09, height: 0.018, at: [0.58, 0.025, -0.01], color: UIColor(red: 0.38, green: 0.20, blue: 0.15, alpha: 1)))
        siege.addChild(makeSphere("Jar", radius: 0.04, at: [0.58, 0.08, -0.01], scale: [0.7, 1.4, 0.7], color: UIColor(red: 0.98, green: 0.52, blue: 0.15, alpha: 1), metallic: true))
        siege.isEnabled = false
        root.addChild(siege)
    }

    private func buildDawn() {
        dawn.addChild(makeBanner(at: [-0.31, 0.52, -0.69], color: UIColor(red: 0.67, green: 0.43, blue: 0.23, alpha: 1)))
        dawn.addChild(makeBanner(at: [0.31, 0.52, -0.69], color: UIColor(red: 0.67, green: 0.43, blue: 0.23, alpha: 1)))
        dawn.addChild(makeCylinder("Vatră stinsă", radius: 0.08, height: 0.015, at: [0.58, 0.025, -0.01], color: UIColor(red: 0.28, green: 0.24, blue: 0.19, alpha: 1)))
        dawn.addChild(makeBox("Pânză arsă", size: [0.28, 0.13, 0.018], at: [-0.52, 0.13, -0.28], color: UIColor(red: 0.28, green: 0.21, blue: 0.18, alpha: 1)))
        dawn.addChild(makeSphere("Lumină de zori", radius: 0.18, at: [0, 0.18, 0.23], scale: [1.8, 0.34, 0.48], color: UIColor(red: 0.84, green: 0.54, blue: 0.27, alpha: 0.30), metallic: true))
        dawn.isEnabled = false
        root.addChild(dawn)
    }

    private func buildAvatar() {
        let steel = UIColor(red: 0.60, green: 0.64, blue: 0.63, alpha: 1)
        let darkSteel = UIColor(red: 0.25, green: 0.30, blue: 0.32, alpha: 1)
        let cloak = UIColor(red: 0.43, green: 0.13, blue: 0.15, alpha: 1)
        let gold = UIColor(red: 0.78, green: 0.57, blue: 0.29, alpha: 1)

        avatar.name = "Străjerul CHRONOS · personaj ficțional"
        avatar.scale = SIMD3<Float>(repeating: 0.001)
        avatar.isEnabled = false
        avatarPose.name = "Postură și respirație"
        avatar.addChild(avatarPose)
        avatarPose.addChild(makeSphere("Mantie de lână", radius: 0.22, at: [0, 0.27, -0.07], scale: [0.78, 1.15, 0.48], color: cloak))
        avatarPose.addChild(makeBox("Jambiere", size: [0.19, 0.15, 0.12], at: [0, 0.09, 0], color: darkSteel, metallic: true))
        avatarPose.addChild(makeBox("Cizmă stângă", size: [0.09, 0.045, 0.14], at: [-0.055, 0.025, 0.025], color: UIColor(red: 0.28, green: 0.22, blue: 0.17, alpha: 1)))
        avatarPose.addChild(makeBox("Cizmă dreaptă", size: [0.09, 0.045, 0.14], at: [0.055, 0.025, 0.025], color: UIColor(red: 0.28, green: 0.22, blue: 0.17, alpha: 1)))
        avatarPose.addChild(makeBox("Platoșă", size: [0.23, 0.25, 0.14], at: [0, 0.32, 0.01], color: steel, metallic: true))
        avatarPose.addChild(makeSphere("Umăr stâng", radius: 0.075, at: [-0.14, 0.40, 0], scale: [1.1, 0.74, 0.95], color: darkSteel, metallic: true))
        avatarPose.addChild(makeSphere("Umăr drept", radius: 0.075, at: [0.14, 0.40, 0], scale: [1.1, 0.74, 0.95], color: darkSteel, metallic: true))
        avatarPose.addChild(makeBox("Braț stâng", size: [0.075, 0.22, 0.08], at: [-0.15, 0.27, 0.015], color: steel, metallic: true))
        avatarPose.addChild(makeBox("Braț drept", size: [0.075, 0.22, 0.08], at: [0.15, 0.27, 0.015], color: steel, metallic: true))
        avatarPose.addChild(makeBox("Brâu", size: [0.24, 0.035, 0.15], at: [0, 0.20, 0.01], color: gold, metallic: true))
        avatarPose.addChild(makeBox("Placă de piept", size: [0.17, 0.075, 0.012], at: [0, 0.34, 0.086], color: gold, metallic: true))
        avatarPose.addChild(makeSphere("Cap", radius: 0.078, at: [0, 0.53, 0.015], color: UIColor(red: 0.65, green: 0.48, blue: 0.34, alpha: 1)))
        avatarPose.addChild(makeSphere("Coif", radius: 0.092, at: [0, 0.57, 0.005], scale: [1.08, 0.67, 1.05], color: darkSteel, metallic: true))
        avatarPose.addChild(makeBox("Vizieră", size: [0.15, 0.025, 0.086], at: [0, 0.53, 0.075], color: gold, metallic: true))
        avatarPose.addChild(makeBox("Apărătoare de ceafă", size: [0.14, 0.08, 0.025], at: [0, 0.50, -0.065], color: darkSteel, metallic: true))
        avatarPose.addChild(makeCone("Pană de coif", radius: 0.034, height: 0.14, at: [0, 0.68, -0.015], color: UIColor(red: 0.64, green: 0.20, blue: 0.17, alpha: 1)))
        avatarPose.addChild(makeSphere("Scut de strajă", radius: 0.14, at: [0.19, 0.29, 0.12], scale: [0.78, 1.0, 0.22], color: UIColor(red: 0.39, green: 0.20, blue: 0.16, alpha: 1), metallic: true))
        avatarPose.addChild(makeBox("Bandă aurie pe scut", size: [0.014, 0.20, 0.012], at: [0.19, 0.29, 0.153], color: gold, metallic: true))
        avatarPose.addChild(makeBox("Bandă transversală pe scut", size: [0.12, 0.014, 0.012], at: [0.19, 0.29, 0.154], color: gold, metallic: true))
        avatarPose.addChild(makeCylinder("Suliță", radius: 0.012, height: 0.62, at: [-0.22, 0.39, 0.02], color: UIColor(red: 0.42, green: 0.30, blue: 0.19, alpha: 1)))
        avatarPose.addChild(makeCone("Vârf de suliță", radius: 0.033, height: 0.10, at: [-0.22, 0.75, 0.02], color: steel, metallic: true))
        avatarPose.addChild(makeSphere("Bază de ancorare", radius: 0.15, at: [0, -0.008, 0], scale: [1.0, 0.035, 1.0], color: UIColor(red: 0.78, green: 0.58, blue: 0.28, alpha: 0.72), metallic: true))
    }

    private func startIdleAnimation() {
        guard idleAnimation == nil else { return }
        idleAnimation = Task { [weak self] in
            var direction: Float = 1
            while !Task.isCancelled {
                guard let pose = self?.avatarPose else { return }
                pose.move(
                    to: Transform(
                        scale: .one,
                        rotation: simd_quatf(angle: 0.018 * direction, axis: [0, 1, 0]),
                        translation: [0, 0.004 * direction, 0]
                    ),
                    relativeTo: pose.parent,
                    duration: 1.6,
                    timingFunction: .easeInOut
                )
                do {
                    try await Task.sleep(nanoseconds: 1_700_000_000)
                } catch {
                    return
                }
                direction *= -1
            }
        }
    }

    private func addLight() {
        light.light.intensity = 6800
        light.light.color = UIColor(red: 1.0, green: 0.83, blue: 0.62, alpha: 1)
        light.position = [-1.4, 2.5, 1.8]
        light.look(at: [0, 0, -0.3], from: light.position, relativeTo: nil)
        root.addChild(light)
    }

    private func makeTree(at position: SIMD3<Float>, height: Float, canopy: UIColor) -> Entity {
        let tree = Entity()
        tree.name = "Copac stilizat"
        tree.position = position
        tree.addChild(makeCylinder("Trunchi", radius: 0.024, height: height * 0.58, at: [0, height * 0.29, 0], color: UIColor(red: 0.34, green: 0.25, blue: 0.17, alpha: 1)))
        tree.addChild(makeCone("Coroană de brad", radius: height * 0.30, height: height * 0.48, at: [0, height * 0.61, 0], color: canopy))
        tree.addChild(makeCone("Vârf de brad", radius: height * 0.22, height: height * 0.38, at: [0, height * 0.81, 0], color: UIColor(red: 0.20, green: 0.31, blue: 0.23, alpha: 1)))
        return tree
    }

    private func makeTorch(at position: SIMD3<Float>, lit: Bool) -> Entity {
        let torch = Entity()
        torch.name = lit ? "Torță aprinsă" : "Torță stinsă"
        torch.position = position
        torch.addChild(makeBox("Suport de torță", size: [0.035, 0.19, 0.035], at: [0, 0.08, 0], color: UIColor(red: 0.36, green: 0.24, blue: 0.16, alpha: 1)))
        torch.addChild(makeBox("Brățară de fier", size: [0.052, 0.025, 0.052], at: [0, 0.17, 0], color: UIColor(red: 0.31, green: 0.34, blue: 0.34, alpha: 1), metallic: true))
        if lit {
            torch.addChild(makeSphere("Flacără de torță", radius: 0.035, at: [0, 0.22, 0], scale: [0.75, 1.5, 0.75], color: UIColor(red: 1.0, green: 0.53, blue: 0.17, alpha: 1)))
            torch.addChild(makeCone("Vârf de flacără", radius: 0.024, height: 0.08, at: [0, 0.28, 0], color: UIColor(red: 1.0, green: 0.78, blue: 0.34, alpha: 1)))
        }
        return torch
    }

    private func makeBanner(at position: SIMD3<Float>, color: UIColor) -> Entity {
        let group = Entity()
        group.addChild(makeCylinder("Catarg", radius: 0.009, height: 0.49, at: [0, 0, 0], color: UIColor(red: 0.43, green: 0.31, blue: 0.19, alpha: 1)))
        group.addChild(makeBox("Pânză", size: [0.15, 0.12, 0.012], at: [0.065, 0.13, 0], color: color))
        group.addChild(makeBox("Margine de steag", size: [0.012, 0.12, 0.014], at: [0.137, 0.13, 0], color: UIColor(red: 0.76, green: 0.58, blue: 0.32, alpha: 1)))
        group.position = position
        return group
    }

    private func makeBox(_ name: String, size: SIMD3<Float>, at position: SIMD3<Float>, color: UIColor, metallic: Bool = false) -> ModelEntity {
        let key = meshKey("box", dimensions: size)
        let mesh = cachedMesh(key) { .generateBox(size: size) }
        let entity = ModelEntity(mesh: mesh, materials: [cachedMaterial(color, metallic: metallic)])
        entity.name = name
        entity.position = position
        return entity
    }

    private func makeSphere(_ name: String, radius: Float, at position: SIMD3<Float>, scale: SIMD3<Float> = .one, color: UIColor, metallic: Bool = false) -> ModelEntity {
        let mesh = cachedMesh(meshKey("sphere", dimensions: [radius, 0, 0])) { .generateSphere(radius: radius) }
        let entity = ModelEntity(mesh: mesh, materials: [cachedMaterial(color, metallic: metallic)])
        entity.name = name
        entity.position = position
        entity.scale = scale
        return entity
    }

    private func makeCylinder(_ name: String, radius: Float, height: Float, at position: SIMD3<Float>, color: UIColor, metallic: Bool = false) -> ModelEntity {
        let mesh = cachedMesh(meshKey("cylinder", dimensions: [radius, height, 0])) {
            if #available(iOS 18.0, *) {
                return .generateCylinder(height: height, radius: radius)
            }
            return .generateBox(size: [radius * 2, height, radius * 2])
        }
        let entity = ModelEntity(mesh: mesh, materials: [cachedMaterial(color, metallic: metallic)])
        entity.name = name
        entity.position = position
        return entity
    }

    private func makeCone(_ name: String, radius: Float, height: Float, at position: SIMD3<Float>, color: UIColor, metallic: Bool = false) -> ModelEntity {
        let mesh = cachedMesh(meshKey("cone", dimensions: [radius, height, 0])) {
            if #available(iOS 18.0, *) {
                return .generateCone(height: height, radius: radius)
            }
            return .generateBox(size: [radius * 2, height, radius * 2])
        }
        let entity = ModelEntity(mesh: mesh, materials: [cachedMaterial(color, metallic: metallic)])
        entity.name = name
        entity.position = position
        return entity
    }

    private func meshKey(_ shape: String, dimensions: SIMD3<Float>) -> String {
        "\(shape):\(Int(dimensions.x * 1_000)):\(Int(dimensions.y * 1_000)):\(Int(dimensions.z * 1_000))"
    }

    private func cachedMesh(_ key: String, build: () -> MeshResource) -> MeshResource {
        if let mesh = meshCache[key] { return mesh }
        let mesh = build()
        meshCache[key] = mesh
        return mesh
    }

    private func cachedMaterial(_ color: UIColor, metallic: Bool) -> SimpleMaterial {
        var red: CGFloat = 0
        var green: CGFloat = 0
        var blue: CGFloat = 0
        var alpha: CGFloat = 0
        color.getRed(&red, green: &green, blue: &blue, alpha: &alpha)
        let key = "\(Int(red * 255)):\(Int(green * 255)):\(Int(blue * 255)):\(Int(alpha * 255)):\(metallic)"
        if let material = materialCache[key] { return material }
        let material = SimpleMaterial(color: color, isMetallic: metallic)
        materialCache[key] = material
        return material
    }
}
