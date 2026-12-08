import ARKit
import Observation

enum ExperienceStage: Equatable {
    case introduction
    case augmentedReality
    case spatialModel
}

enum RobotTracking: Equatable {
    case waiting
    case searching
    case tracked
    case lost
    case manual
    case unavailable
}

struct SpatialCapabilities {
    var imageTracking = false
    var lidarMesh = false
    var sceneDepth = false
    var personDepth = false
}

@MainActor
@Observable
final class ExperienceStore {
    let story: LoadedStory
    var stage: ExperienceStage = .introduction
    var actIndex = 0
    var tracking: RobotTracking = .waiting
    var capabilities = SpatialCapabilities()
    var planeReady = false
    var worldPlaced = false
    var sceneScale: Float = 1
    var sceneRotation: Float = 0
    var trackingPosition: SIMD3<Float>?
    var cameraPermissionDenied = false
    var isStarting = false

    init() {
        story = StoryContent.load()
    }

    var currentAct: StoryAct? {
        guard story.acts.indices.contains(actIndex) else { return nil }
        return story.acts[actIndex]
    }

    func begin() async {
        guard !isStarting else { return }
        isStarting = true
        defer { isStarting = false }
        cameraPermissionDenied = false
        capabilities.imageTracking = ARWorldTrackingConfiguration.isSupported
        capabilities.lidarMesh = ARWorldTrackingConfiguration.supportsSceneReconstruction(.meshWithClassification)
            || ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh)
        capabilities.sceneDepth = ARWorldTrackingConfiguration.supportsFrameSemantics(.sceneDepth)
        capabilities.personDepth = ARWorldTrackingConfiguration.supportsFrameSemantics(.personSegmentationWithDepth)

        guard capabilities.imageTracking else {
            stage = .spatialModel
            tracking = .unavailable
            return
        }

        let authorization = AVCameraAuthorization.current
        let permitted: Bool
        switch authorization {
        case .authorized:
            permitted = true
        case .notDetermined:
            permitted = await AVCameraAuthorization.request()
        default:
            permitted = false
        }

        if permitted {
            stage = .augmentedReality
            tracking = .searching
            planeReady = false
            worldPlaced = false
        } else {
            let currentAuthorization = AVCameraAuthorization.current
            cameraPermissionDenied = currentAuthorization == .denied || currentAuthorization == .restricted
            stage = .spatialModel
            tracking = .unavailable
        }
    }

    func useSpatialModel() {
        stage = .spatialModel
        tracking = .unavailable
        planeReady = false
        worldPlaced = true
    }

    func selectAct(_ index: Int) {
        guard story.acts.indices.contains(index) else { return }
        actIndex = index
    }

    func nextAct() {
        selectAct(min(actIndex + 1, story.acts.count - 1))
    }

    func previousAct() {
        selectAct(max(actIndex - 1, 0))
    }

    func reportTracking(_ state: RobotTracking, position: SIMD3<Float>? = nil) {
        tracking = state
        trackingPosition = position
    }

    func reportPlacement(planeReady: Bool, worldPlaced: Bool) {
        self.planeReady = planeReady
        self.worldPlaced = worldPlaced
    }

    func transformScene(scaleMultiplier: Float, rotationDelta: Float) {
        guard scaleMultiplier.isFinite, scaleMultiplier > 0, rotationDelta.isFinite else { return }
        let nextScale = sceneScale * scaleMultiplier
        guard nextScale.isFinite else { return }
        sceneScale = min(max(nextScale, 0.45), 1.8)
        sceneRotation = normalizedRotation(sceneRotation + rotationDelta)
    }

    func adjustScene(by delta: Float) {
        guard delta.isFinite else { return }
        let nextScale = sceneScale + delta
        guard nextScale.isFinite else { return }
        sceneScale = min(max(nextScale, 0.45), 1.8)
    }

    func rotateScene(by delta: Float) {
        guard delta.isFinite else { return }
        sceneRotation = normalizedRotation(sceneRotation + delta)
    }

    private func normalizedRotation(_ radians: Float) -> Float {
        guard radians.isFinite else { return sceneRotation }
        return radians.truncatingRemainder(dividingBy: 2 * .pi)
    }

}

import AVFoundation

enum AVCameraAuthorization {
    static var current: AVAuthorizationStatus {
        AVCaptureDevice.authorizationStatus(for: .video)
    }

    static func request() async -> Bool {
        await AVCaptureDevice.requestAccess(for: .video)
    }
}
