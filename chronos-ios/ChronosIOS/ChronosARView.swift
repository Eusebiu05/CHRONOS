@preconcurrency import ARKit
import RealityKit
import SwiftUI
import UIKit

struct ChronosARView: UIViewRepresentable {
    enum Mode: Equatable {
        case tracking
        case preview
    }

    let mode: Mode
    let act: StoryAct?
    let sceneScale: Float
    let sceneRotation: Float
    let animationsEnabled: Bool
    let onTracking: (RobotTracking, SIMD3<Float>?) -> Void
    let onPlacement: (Bool, Bool) -> Void
    let onSceneTransform: (Float, Float) -> Void
    let onProximity: (Int) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onTracking: onTracking, onPlacement: onPlacement, onSceneTransform: onSceneTransform, onProximity: onProximity)
    }

    func makeUIView(context: Context) -> ARView {
        let cameraMode: ARView.CameraMode = mode == .tracking ? .ar : .nonAR
        let view = ARView(frame: .zero, cameraMode: cameraMode, automaticallyConfigureSession: false)
        context.coordinator.configure(view, mode: mode, act: act, scale: sceneScale, rotation: sceneRotation, animationsEnabled: animationsEnabled)
        return view
    }

    func updateUIView(_ view: ARView, context: Context) {
        context.coordinator.onTracking = onTracking
        context.coordinator.onPlacement = onPlacement
        context.coordinator.onSceneTransform = onSceneTransform
        context.coordinator.update(
            mode: mode,
            act: act,
            scale: sceneScale,
            rotation: sceneRotation,
            animationsEnabled: animationsEnabled,
            onProximity: onProximity
        )
    }

    static func dismantleUIView(_ view: ARView, coordinator: Coordinator) {
        coordinator.teardown(view)
    }

    @MainActor
    final class Coordinator: NSObject, @preconcurrency ARSessionDelegate, UIGestureRecognizerDelegate {
        var onTracking: (RobotTracking, SIMD3<Float>?) -> Void
        var onPlacement: (Bool, Bool) -> Void
        var onSceneTransform: (Float, Float) -> Void
        var onProximity: (Int) -> Void

        private weak var view: ARView?
        private var trackingConfiguration: ARWorldTrackingConfiguration?
        private var lifecycleObservers: [NSObjectProtocol] = []
        private var mode: Mode = .tracking
        private var animationsEnabled = true
        private var world: SiegeWorld?
        private var stageAnchor: AnchorEntity?
        private var avatarAnchor: AnchorEntity?
        private var trackedImageID: UUID?
        private var latestRobotTransform: simd_float4x4?
        private var currentAvatarTransform: Transform?
        private var lastTrackingPosition: SIMD3<Float>?
        private var lastTrackingTime = Date()
        private var lastReportedPlaneReady = false
        private var lastPlaneCheckAt = Date.distantPast
        private var lastReportedTrackingState: RobotTracking?
        private var lastReportedTrackingPosition: SIMD3<Float>?
        private var lastTrackingReportAt = Date.distantPast
        private var worldPlaced = false
        private var recoveryAttempts = 0
        private var actID: Int?
        private var requestedAct: StoryAct?
        private var requestedScale: Float = 1
        private var requestedRotation: Float = 0
        private var appliedScale: Float = 1
        private var appliedRotation: Float = 0
        private var proximitySamples = 0
        private var firedWaypoints: Set<Int> = []
        private var lastLocalZ: Float?

        init(
            onTracking: @escaping (RobotTracking, SIMD3<Float>?) -> Void,
            onPlacement: @escaping (Bool, Bool) -> Void,
            onSceneTransform: @escaping (Float, Float) -> Void,
            onProximity: @escaping (Int) -> Void
        ) {
            self.onTracking = onTracking
            self.onPlacement = onPlacement
            self.onSceneTransform = onSceneTransform
            self.onProximity = onProximity
        }

        func configure(_ view: ARView, mode: Mode, act: StoryAct?, scale: Float, rotation: Float, animationsEnabled: Bool) {
            self.view = view
            self.mode = mode
            self.animationsEnabled = animationsEnabled
            requestedAct = act
            requestedScale = scale
            requestedRotation = rotation
            appliedRotation = rotation
            if mode == .tracking {
                configureTracking(view)
            } else {
                configurePreview(view, act: act, scale: scale, rotation: rotation)
            }
        }

        func update(mode: Mode, act: StoryAct?, scale: Float, rotation: Float, animationsEnabled: Bool, onProximity: @escaping (Int) -> Void) {
            requestedAct = act
            requestedScale = scale
            requestedRotation = rotation
            self.onProximity = onProximity
            guard mode == self.mode else { return }
            world?.setMotionEnabled(animationsEnabled)
            if let act, act.id != actID {
                actID = act.id
                world?.setAct(act)
            }
            if abs(appliedScale - scale) > 0.001 {
                appliedScale = scale
                world?.setScale(scale)
            }
            if abs(appliedRotation - rotation) > 0.001 {
                appliedRotation = rotation
                world?.setRotation(rotation)
            }
        }

        private func configureTracking(_ view: ARView) {
            guard ARWorldTrackingConfiguration.isSupported else {
                onTracking(.unavailable, nil)
                onPlacement(false, false)
                return
            }

            let configuration = makeTrackingConfiguration()
            trackingConfiguration = configuration
            view.session.delegate = self
            view.session.run(configuration, options: [.resetTracking, .removeExistingAnchors])
            observeApplicationLifecycle()

            let tap = UITapGestureRecognizer(target: self, action: #selector(placeAtReticle(_:)))
            tap.cancelsTouchesInView = false
            tap.delegate = self
            view.addGestureRecognizer(tap)

            let pinch = UIPinchGestureRecognizer(target: self, action: #selector(transformScene(_:)))
            pinch.cancelsTouchesInView = false
            pinch.delegate = self
            view.addGestureRecognizer(pinch)

            let rotation = UIRotationGestureRecognizer(target: self, action: #selector(transformScene(_:)))
            rotation.cancelsTouchesInView = false
            rotation.delegate = self
            view.addGestureRecognizer(rotation)

            onTracking(.searching, nil)
            onPlacement(false, false)
        }

        private func makeTrackingConfiguration() -> ARWorldTrackingConfiguration {
            let configuration = ARWorldTrackingConfiguration()
            configuration.planeDetection = [.horizontal]
            if let marker = makeMarkerReference() {
                configuration.detectionImages = [marker]
                configuration.maximumNumberOfTrackedImages = 1
            }
            if ARWorldTrackingConfiguration.supportsFrameSemantics(.sceneDepth) {
                configuration.frameSemantics.insert(.sceneDepth)
            }
            if ARWorldTrackingConfiguration.supportsFrameSemantics(.personSegmentationWithDepth) {
                configuration.frameSemantics.insert(.personSegmentationWithDepth)
            }
            if ARWorldTrackingConfiguration.supportsSceneReconstruction(.meshWithClassification) {
                configuration.sceneReconstruction = .meshWithClassification
                view?.environment.sceneUnderstanding.options.insert(.occlusion)
            } else if ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh) {
                configuration.sceneReconstruction = .mesh
                view?.environment.sceneUnderstanding.options.insert(.occlusion)
            }
            return configuration
        }

        private func observeApplicationLifecycle() {
            guard lifecycleObservers.isEmpty else { return }
            let center = NotificationCenter.default
            lifecycleObservers.append(center.addObserver(
                forName: UIApplication.didEnterBackgroundNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                Task { @MainActor [weak self] in self?.pauseForBackground() }
            })
            lifecycleObservers.append(center.addObserver(
                forName: UIApplication.willEnterForegroundNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                Task { @MainActor [weak self] in self?.resumeAfterBackground() }
            })
        }

        private func pauseForBackground() {
            guard mode == .tracking, let view else { return }
            view.session.pause()
            robotWasLost()
        }

        private func resumeAfterBackground() {
            guard mode == .tracking, let view, let trackingConfiguration else { return }
            view.session.run(trackingConfiguration, options: [])
            reportTracking(.searching, position: nil)
        }

        func teardown(_ view: ARView) {
            lifecycleObservers.forEach { NotificationCenter.default.removeObserver($0) }
            lifecycleObservers.removeAll()
            view.session.pause()
            view.session.delegate = nil
            Array(view.scene.anchors).forEach(view.scene.removeAnchor)
            world?.stopIdleAnimation()
            world = nil
            stageAnchor = nil
            avatarAnchor = nil
            self.view = nil
        }

        private func configurePreview(_ view: ARView, act: StoryAct?, scale: Float, rotation: Float) {
            view.environment.background = .color(UIColor(red: 0.055, green: 0.067, blue: 0.075, alpha: 1))
            let anchor = AnchorEntity(world: .zero)
            let world = SiegeWorld(animationsEnabled: animationsEnabled)
            anchor.addChild(world.root)
            world.root.addChild(world.avatar)
            view.scene.addAnchor(anchor)
            self.world = world
            stageAnchor = anchor
            worldPlaced = true
            if let act { world.setAct(act); actID = act.id }
            world.setAvatarMode(.virtual, act: act)
            world.setRotation(rotation)
            world.setScale(scale, animated: true)
            appliedScale = scale
            appliedRotation = rotation

            let cameraAnchor = AnchorEntity(world: .zero)
            let camera = PerspectiveCamera()
            camera.position = [0, 1.18, 3.2]
            camera.look(at: [0, 0.20, -0.30], from: camera.position, relativeTo: nil)
            cameraAnchor.addChild(camera)
            view.scene.addAnchor(cameraAnchor)
            onTracking(.unavailable, nil)
            onPlacement(false, true)
        }

        private func makeMarkerReference() -> ARReferenceImage? {
            guard let cgImage = UIImage(named: "ChronosMarker")?.cgImage else { return nil }
            let marker = ARReferenceImage(cgImage, orientation: .up, physicalWidth: 0.15)
            marker.name = "chronos-reference-image-150mm · pătrat 120mm"
            return marker
        }

        func session(_ session: ARSession, didAdd anchors: [ARAnchor]) {
            for case let marker as ARImageAnchor in anchors {
                trackedImageID = marker.identifier
                DispatchQueue.main.async { [weak self] in
                    self?.updateAvatar(with: marker.transform)
                }
            }
        }

        func session(_ session: ARSession, didUpdate anchors: [ARAnchor]) {
            for case let marker as ARImageAnchor in anchors where marker.identifier == trackedImageID {
                DispatchQueue.main.async { [weak self] in
                    guard let self else { return }
                    if marker.isTracked {
                        self.updateAvatar(with: marker.transform)
                    } else {
                        self.robotWasLost()
                    }
                }
            }
        }

        func session(_ session: ARSession, didRemove anchors: [ARAnchor]) {
            guard anchors.contains(where: { $0.identifier == trackedImageID }) else { return }
            DispatchQueue.main.async { [weak self] in
                self?.robotWasLost()
                self?.trackedImageID = nil
            }
        }

        func session(_ session: ARSession, didUpdate frame: ARFrame) {
            guard mode == .tracking else { return }
            if case .normal = frame.camera.trackingState { recoveryAttempts = 0 }
            guard !worldPlaced, let view,
                  Date().timeIntervalSince(lastPlaneCheckAt) >= 0.12 else { return }
            lastPlaneCheckAt = Date()
            let ready = centerRaycast(in: view) != nil
            guard ready != lastReportedPlaneReady else { return }
            lastReportedPlaneReady = ready
            DispatchQueue.main.async { [weak self] in
                guard let self, !self.worldPlaced else { return }
                self.onPlacement(ready, false)
            }
        }

        func session(_ session: ARSession, didFailWithError error: Error) {
            NSLog("CHRONOS ARSession: %@", error.localizedDescription)
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                if self.recoveryAttempts == 0, let configuration = self.trackingConfiguration {
                    self.recoveryAttempts += 1
                    session.run(configuration, options: [])
                    self.reportTracking(.searching, position: nil)
                } else {
                    self.reportTracking(.unavailable, position: self.lastTrackingPosition)
                }
            }
        }

        func sessionWasInterrupted(_ session: ARSession) {
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.robotWasLost()
                self.reportTracking(.lost, position: self.lastTrackingPosition)
            }
        }

        func sessionInterruptionEnded(_ session: ARSession) {
            DispatchQueue.main.async { [weak self] in self?.resumeAfterBackground() }
        }

        private func centerRaycast(in view: ARView) -> ARRaycastResult? {
            let center = CGPoint(x: view.bounds.midX, y: view.bounds.midY)
            if let query = view.makeRaycastQuery(from: center, allowing: .existingPlaneGeometry, alignment: .horizontal),
               let hit = view.session.raycast(query).first {
                return hit
            }
            guard let query = view.makeRaycastQuery(from: center, allowing: .estimatedPlane, alignment: .horizontal) else { return nil }
            return view.session.raycast(query).first
        }

        private func placeWorldAtReticle() {
            guard let view, !worldPlaced, let result = centerRaycast(in: view) else { return }

            let world = SiegeWorld(animationsEnabled: animationsEnabled)
            let stage = AnchorEntity(world: .zero)
            stage.transform = Transform(matrix: result.worldTransform)
            stage.addChild(world.root)
            world.root.addChild(world.avatar)
            view.scene.addAnchor(stage)
            self.world = world
            stageAnchor = stage
            worldPlaced = true
            if let requestedAct {
                world.setAct(requestedAct)
                actID = requestedAct.id
            }
            world.setRotation(requestedRotation)
            world.setAvatarMode(.virtual, act: requestedAct)
            world.setScale(requestedScale, animated: true)
            appliedScale = requestedScale
            appliedRotation = requestedRotation
            lastReportedPlaneReady = false
            onPlacement(false, true)

            if let latestRobotTransform {
                updateAvatar(with: latestRobotTransform)
            } else {
                onTracking(.searching, nil)
            }
        }

        private func updateAvatar(with matrix: simd_float4x4) {
            guard matrix.isFinitePose else {
                robotWasLost()
                return
            }
            latestRobotTransform = matrix
            guard worldPlaced, let view, let world else {
                reportTracking(.tracked, position: matrix.translation)
                return
            }

            if avatarAnchor == nil {
                let avatarWorld = world.avatar.transformMatrix(relativeTo: nil)
                let avatarPose = Transform(matrix: avatarWorld)
                let anchorPosition = avatarPose.translation - SIMD3<Float>(0, 0.07, 0)
                let startingAnchor = Transform(scale: .one, rotation: avatarPose.rotation, translation: anchorPosition)
                let startingScale = world.root.scale.x * world.avatar.scale.x
                world.avatar.removeFromParent()
                let anchor = AnchorEntity(world: .zero)
                anchor.transform = startingAnchor
                world.setAvatarMode(.robot, act: requestedAct)
                world.avatar.scale = SIMD3<Float>(repeating: startingScale)
                anchor.addChild(world.avatar)
                view.scene.addAnchor(anchor)
                avatarAnchor = anchor
                let seated = Transform(scale: .one, rotation: simd_quatf(angle: 0, axis: [0, 1, 0]), translation: [0, 0.07, 0])
                if animationsEnabled {
                    world.avatar.move(to: seated, relativeTo: anchor, duration: 0.75, timingFunction: .easeInOut)
                } else {
                    world.avatar.transform = seated
                }
                currentAvatarTransform = startingAnchor
            }

            let target = Transform(matrix: matrix)
            let current = currentAvatarTransform ?? target
            let factor: Float = 0.24
            let translation = current.translation + (target.translation - current.translation) * factor
            let rotation = simd_slerp(current.rotation, target.rotation, factor)
            let smoothed = Transform(scale: .one, rotation: rotation, translation: translation)
            avatarAnchor?.transform = smoothed
            avatarAnchor?.isEnabled = true
            currentAvatarTransform = smoothed

            let now = Date()
            let delta = max(now.timeIntervalSince(lastTrackingTime), 0.016)
            let position = matrix.translation
            let movement = lastTrackingPosition.map { simd_distance($0, position) / Float(delta) } ?? 0
            world.animateAvatar(isMoving: movement > 0.055)
            triggerWaypoint(worldPosition: position, movement: movement)
            lastTrackingPosition = position
            lastTrackingTime = now
            reportTracking(.tracked, position: position)
        }

        private func robotWasLost() {
            guard latestRobotTransform != nil else { return }
            latestRobotTransform = nil
            if let world, stageAnchor != nil, avatarAnchor != nil {
                let avatarWorld = world.avatar.transformMatrix(relativeTo: nil)
                let stageWorld = world.root.transformMatrix(relativeTo: nil)
                let local = simd_mul(stageWorld.inverse, avatarWorld)
                world.avatar.removeFromParent()
                avatarAnchor?.removeFromParent()
                avatarAnchor = nil
                world.root.addChild(world.avatar)
                world.avatar.transform = Transform(matrix: local)
                world.setAvatarMode(.virtual, act: requestedAct)
            }
            reportTracking(.lost, position: lastTrackingPosition)
        }

        private func triggerWaypoint(worldPosition: SIMD3<Float>, movement: Float) {
            guard movement > 0.075, let world, let actID else {
                proximitySamples = 0
                lastLocalZ = nil
                return
            }
            let local = simd_mul(
                world.root.transformMatrix(relativeTo: nil).inverse,
                SIMD4<Float>(worldPosition.x, worldPosition.y, worldPosition.z, 1)
            )
            let z = local.z
            let direction = z - (lastLocalZ ?? z)
            lastLocalZ = z

            let nextAct: Int
            let reached: Bool
            switch actID {
            case 0:
                nextAct = 1
                reached = z < -0.34
            case 1:
                nextAct = 2
                reached = z < -0.77
            case 2:
                nextAct = 3
                reached = z > -0.12 && direction > 0
            default:
                proximitySamples = 0
                return
            }

            guard reached, !firedWaypoints.contains(nextAct) else {
                proximitySamples = 0
                return
            }
            proximitySamples += 1
            guard proximitySamples >= 8 else { return }
            proximitySamples = 0
            firedWaypoints.insert(nextAct)
            onProximity(nextAct)
        }

        @objc private func placeAtReticle(_ recognizer: UITapGestureRecognizer) {
            placeWorldAtReticle()
        }

        @objc private func transformScene(_ recognizer: UIGestureRecognizer) {
            guard recognizer.state == .changed else { return }
            if let pinch = recognizer as? UIPinchGestureRecognizer {
                let multiplier = Float(pinch.scale)
                pinch.scale = 1
                onSceneTransform(multiplier, 0)
            } else if let rotation = recognizer as? UIRotationGestureRecognizer {
                let radians = Float(rotation.rotation)
                rotation.rotation = 0
                onSceneTransform(1, radians)
            }
        }

        func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer) -> Bool {
            true
        }

        private func reportTracking(_ state: RobotTracking, position: SIMD3<Float>?) {
            let now = Date()
            let moved = position.flatMap { next in
                lastReportedTrackingPosition.map { simd_distance($0, next) > 0.015 }
            } ?? false
            let stateChanged = state != lastReportedTrackingState
            guard stateChanged || (now.timeIntervalSince(lastTrackingReportAt) >= 0.2 && moved) else { return }
            lastReportedTrackingState = state
            lastReportedTrackingPosition = position
            lastTrackingReportAt = now
            onTracking(state, position)
        }
    }
}

private extension simd_float4x4 {
    var translation: SIMD3<Float> {
        SIMD3(columns.3.x, columns.3.y, columns.3.z)
    }

    var isFinitePose: Bool {
        let first = columns.0
        let second = columns.1
        let third = columns.2
        let fourth = columns.3
        return first.x.isFinite && first.y.isFinite && first.z.isFinite && first.w.isFinite
            && second.x.isFinite && second.y.isFinite && second.z.isFinite && second.w.isFinite
            && third.x.isFinite && third.y.isFinite && third.z.isFinite && third.w.isFinite
            && fourth.x.isFinite && fourth.y.isFinite && fourth.z.isFinite && abs(fourth.w - 1) < 0.01
            && simd_length(translation) < 50
    }
}
