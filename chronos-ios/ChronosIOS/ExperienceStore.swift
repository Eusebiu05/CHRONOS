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
    var manualPlacementRequested = false
    var sceneScale: Float = 1
    var sceneRotation: Float = 0
    var trackingPosition: SIMD3<Float>?
    var cameraPermissionDenied = false

    init() {
        story = StoryContent.load()
    }

    var currentAct: StoryAct? {
        guard story.acts.indices.contains(actIndex) else { return nil }
        return story.acts[actIndex]
    }

    func begin() async {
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
        } else {
            cameraPermissionDenied = authorization == .denied || authorization == .restricted
            stage = .spatialModel
            tracking = .unavailable
        }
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
        if state == .manual { manualPlacementRequested = false }
    }

    func requestManualPlacement() {
        manualPlacementRequested = true
        tracking = .searching
    }

    func finishManualPlacement() {
        manualPlacementRequested = false
        tracking = .manual
    }

    func adjustScene(by delta: Float) {
        sceneScale = min(max(sceneScale + delta, 0.65), 1.45)
    }

    func rotateScene(by delta: Float) {
        sceneRotation += delta
    }

    func resetScene() {
        manualPlacementRequested = false
        trackingPosition = nil
        sceneScale = 1
        sceneRotation = 0
        tracking = stage == .augmentedReality ? .searching : .unavailable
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
