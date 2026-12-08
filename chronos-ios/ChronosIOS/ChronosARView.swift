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
    let manualPlacementRequested: Bool
    let resetToken: Int
    let onTracking: (RobotTracking, SIMD3<Float>?) -> Void
    let onProximity: (Int) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onTracking: onTracking, onProximity: onProximity)
    }

    func makeUIView(context: Context) -> ARView {
        let cameraMode: ARView.CameraMode = mode == .tracking ? .ar : .nonAR
        let view = ARView(frame: .zero, cameraMode: cameraMode, automaticallyConfigureSession: false)
        context.coordinator.configure(view, mode: mode, act: act, scale: sceneScale, rotation: sceneRotation)
        return view
    }

    func updateUIView(_ view: ARView, context: Context) {
        context.coordinator.onTracking = onTracking
        context.coordinator.update(
            mode: mode,
            act: act,
            scale: sceneScale,
            rotation: sceneRotation,
            manualPlacementRequested: manualPlacementRequested,
            resetToken: resetToken,
            onProximity: onProximity
        )
    }

    static func dismantleUIView(_ view: ARView, coordinator: Coordinator) {
        view.session.pause()
        view.session.delegate = nil
    }

    @MainActor
    final class Coordinator: NSObject, @preconcurrency ARSessionDelegate {
        var onTracking: (RobotTracking, SIMD3<Float>?) -> Void
        var onProximity: (Int) -> Void

        private weak var view: ARView?
        private var mode: Mode = .tracking
        private var world: SiegeWorld?
        private var stageAnchor: AnchorEntity?
        private var avatarAnchor: AnchorEntity?
        private var trackedImageID: UUID?
        private var currentAvatarTransform: Transform?
        private var lastTrackingPosition: SIMD3<Float>?
        private var lastTrackingTime = Date()
        private var awaitingManualPlacement = false
        private var resetToken = 0
        private var configured = false
        private var actID: Int?
        private var requestedAct: StoryAct?
        private var requestedScale: Float = 1
        private var appliedScale: Float = 1
        private var appliedRotation: Float = 0
        private var proximitySamples = 0
        private var firedWaypoints: Set<Int> = []
        private var lastLocalZ: Float?

        init(onTracking: @escaping (RobotTracking, SIMD3<Float>?) -> Void, onProximity: @escaping (Int) -> Void) {
            self.onTracking = onTracking
            self.onProximity = onProximity
        }

        func configure(_ view: ARView, mode: Mode, act: StoryAct?, scale: Float, rotation: Float) {
            self.view = view
            self.mode = mode
            requestedAct = act
            requestedScale = scale
            appliedRotation = rotation
            if mode == .tracking {
                configureTracking(view)
            } else {
                configurePreview(view, act: act, scale: scale)
            }
        }

        func update(mode: Mode, act: StoryAct?, scale: Float, rotation: Float, manualPlacementRequested: Bool, resetToken: Int, onProximity: @escaping (Int) -> Void) {
            requestedAct = act
            requestedScale = scale
            self.onProximity = onProximity
            if self.resetToken != resetToken {
                self.resetToken = resetToken
                resetTracking()
            }
            awaitingManualPlacement = manualPlacementRequested
            guard mode == self.mode else { return }
            if let act, act.id != actID {
                actID = act.id
                world?.setAct(act)
            }
            if abs(appliedScale - scale) > 0.001 {
                appliedScale = scale
                world?.setScale(scale)
            }
            if self.mode == .preview, abs(appliedRotation - rotation) > 0.001 {
                appliedRotation = rotation
                world?.setRotation(rotation)
            }
        }

        private func configureTracking(_ view: ARView) {
            guard ARWorldTrackingConfiguration.isSupported else {
                onTracking(.unavailable, nil)
                return
            }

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
                view.environment.sceneUnderstanding.options.insert(.occlusion)
            } else if ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh) {
                configuration.sceneReconstruction = .mesh
                view.environment.sceneUnderstanding.options.insert(.occlusion)
            }

            view.session.delegate = self
            view.session.run(configuration, options: [.resetTracking, .removeExistingAnchors])
            let tap = UITapGestureRecognizer(target: self, action: #selector(placeManually(_:)))
            tap.cancelsTouchesInView = false
            view.addGestureRecognizer(tap)
            configured = true
            onTracking(.searching, nil)
        }

        private func configurePreview(_ view: ARView, act: StoryAct?, scale: Float, rotation: Float = 0) {
            view.environment.background = .color(UIColor(red: 0.055, green: 0.067, blue: 0.075, alpha: 1))
            let anchor = AnchorEntity(world: .zero)
            let world = SiegeWorld()
            anchor.addChild(world.root)
            world.avatar.position = [0, 0.07, 0]
            anchor.addChild(world.avatar)
            view.scene.addAnchor(anchor)
            if let act { world.setAct(act); actID = act.id }
            if abs(scale - 1) > 0.001 { world.setScale(scale) }
            if abs(rotation) > 0.001 { world.setRotation(rotation) }
            appliedScale = scale
            appliedRotation = rotation
            self.world = world
            stageAnchor = anchor
            avatarAnchor = anchor

            let cameraAnchor = AnchorEntity(world: .zero)
            let camera = PerspectiveCamera()
            camera.position = [0, 1.18, 3.2]
            camera.look(at: [0, 0.20, -0.30], from: camera.position, relativeTo: nil)
            cameraAnchor.addChild(camera)
            view.scene.addAnchor(cameraAnchor)
            onTracking(.unavailable, nil)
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
                    guard let self else { return }
                    if self.stageAnchor == nil {
                        self.createWorld(at: marker.transform)
                    }
                    self.updateAvatar(with: marker.transform)
                }
            }
        }

        func session(_ session: ARSession, didUpdate anchors: [ARAnchor]) {
            for case let marker as ARImageAnchor in anchors where marker.identifier == trackedImageID {
                DispatchQueue.main.async { [weak self] in
                    guard let self else { return }
                    guard marker.isTracked else {
                        self.avatarAnchor?.isEnabled = false
                        self.onTracking(.lost, self.lastTrackingPosition)
                        return
                    }
                    self.updateAvatar(with: marker.transform)
                }
            }
        }

        func session(_ session: ARSession, didRemove anchors: [ARAnchor]) {
            guard anchors.contains(where: { $0.identifier == trackedImageID }) else { return }
            DispatchQueue.main.async { [weak self] in
                self?.avatarAnchor?.isEnabled = false
                self?.onTracking(.lost, self?.lastTrackingPosition)
            }
        }

        func session(_ session: ARSession, didFailWithError error: Error) {
            DispatchQueue.main.async { [weak self] in
                self?.onTracking(.unavailable, self?.lastTrackingPosition)
            }
        }

        private func createWorld(at matrix: simd_float4x4) {
            guard let view else { return }
            if let world, let stageAnchor, let avatarAnchor {
                stageAnchor.transform = Transform(matrix: matrix)
                avatarAnchor.transform = Transform(matrix: matrix)
                avatarAnchor.isEnabled = true
                currentAvatarTransform = Transform(matrix: matrix)
                world.setScale(requestedScale)
                onTracking(.manual, matrix.translation)
                return
            }
            let world = SiegeWorld()
            let stage = AnchorEntity(world: .zero)
            stage.transform = Transform(matrix: matrix)
            stage.addChild(world.root)
            view.scene.addAnchor(stage)

            let avatar = AnchorEntity(world: .zero)
            avatar.transform = Transform(matrix: matrix)
            world.avatar.position = [0, 0.07, 0]
            avatar.addChild(world.avatar)
            view.scene.addAnchor(avatar)

            if let requestedAct {
                world.setAct(requestedAct)
                actID = requestedAct.id
            }
            if abs(requestedScale - 1) > 0.001 { world.setScale(requestedScale) }
            appliedScale = requestedScale
            stageAnchor = stage
            avatarAnchor = avatar
            self.world = world
            onTracking(.tracked, matrix.translation)
        }

        private func updateAvatar(with matrix: simd_float4x4) {
            guard let world else { return }
            if stageAnchor == nil {
                createWorld(at: matrix)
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
            onTracking(.tracked, position)
        }

        private func triggerWaypoint(worldPosition: SIMD3<Float>, movement: Float) {
            guard movement > 0.075, let stageAnchor, let actID else {
                proximitySamples = 0
                lastLocalZ = nil
                return
            }
            let local = simd_mul(
                stageAnchor.transform.matrix.inverse,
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

        @objc private func placeManually(_ recognizer: UITapGestureRecognizer) {
            guard awaitingManualPlacement,
                  let view,
                  let query = view.makeRaycastQuery(from: recognizer.location(in: view), allowing: .estimatedPlane, alignment: .horizontal),
                  let result = view.session.raycast(query).first else { return }
            createWorld(at: result.worldTransform)
            currentAvatarTransform = Transform(matrix: result.worldTransform)
            awaitingManualPlacement = false
            onTracking(.manual, result.worldTransform.translation)
        }

        private func resetTracking() {
            guard let view else { return }
            view.scene.anchors.removeAll()
            stageAnchor = nil
            avatarAnchor = nil
            world = nil
            trackedImageID = nil
            currentAvatarTransform = nil
            lastTrackingPosition = nil
            lastLocalZ = nil
            proximitySamples = 0
            firedWaypoints.removeAll()
            actID = nil

            if mode == .tracking, configured {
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
                    view.environment.sceneUnderstanding.options.insert(.occlusion)
                } else if ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh) {
                    configuration.sceneReconstruction = .mesh
                    view.environment.sceneUnderstanding.options.insert(.occlusion)
                }
                view.session.run(configuration, options: [.resetTracking, .removeExistingAnchors])
                onTracking(.searching, nil)
            } else if mode == .preview {
                configurePreview(view, act: requestedAct, scale: requestedScale, rotation: appliedRotation)
            }
        }
    }
}

private extension simd_float4x4 {
    var translation: SIMD3<Float> {
        SIMD3(columns.3.x, columns.3.y, columns.3.z)
    }
}
