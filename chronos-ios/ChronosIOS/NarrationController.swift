@preconcurrency import AVFoundation
import Observation

@MainActor
@Observable
final class NarrationController: NSObject, AVSpeechSynthesizerDelegate {
    enum Playback: Equatable {
        case idle, speaking, paused
    }

    var playback: Playback = .idle
    var outputName = "Ieșirea audio selectată de iPhone"
    var voiceAvailable = true

    @ObservationIgnored private let synthesizer = AVSpeechSynthesizer()
    @ObservationIgnored private var activeUtteranceID: ObjectIdentifier?
    @ObservationIgnored private var audioObservers: [NSObjectProtocol] = []

    override init() {
        super.init()
        synthesizer.delegate = self
    }

    deinit {
        audioObservers.forEach { NotificationCenter.default.removeObserver($0) }
    }

    func speak(_ text: String) {
        speak(text, rate: AVSpeechUtteranceDefaultSpeechRate * 0.91, pitch: 0.92)
    }

    func speak(_ act: StoryAct) {
        let isNarrator = act.id == 0
        speak(
            act.narration,
            rate: AVSpeechUtteranceDefaultSpeechRate * (isNarrator ? 0.90 : 0.88),
            pitch: isNarrator ? 0.99 : 0.90
        )
    }

    private func speak(_ text: String, rate: Float, pitch: Float) {
        guard !text.isEmpty else { return }
        activeUtteranceID = nil
        if synthesizer.isSpeaking { synthesizer.stopSpeaking(at: .immediate) }
        configureAudio()
        let utterance = AVSpeechUtterance(string: text)
        let voice = AVSpeechSynthesisVoice(language: "ro-RO")
        utterance.voice = voice
        voiceAvailable = voice != nil
        utterance.rate = rate
        utterance.pitchMultiplier = pitch
        utterance.preUtteranceDelay = 0.18
        utterance.postUtteranceDelay = 0.22
        activeUtteranceID = ObjectIdentifier(utterance)
        synthesizer.speak(utterance)
        playback = .speaking
        updateRoute()
    }

    func pauseOrResume() {
        switch playback {
        case .speaking:
            if synthesizer.pauseSpeaking(at: .immediate) { playback = .paused }
        case .paused:
            if synthesizer.continueSpeaking() { playback = .speaking }
        case .idle:
            break
        }
    }

    func stop() {
        activeUtteranceID = nil
        synthesizer.stopSpeaking(at: .immediate)
        playback = .idle
    }

    private func observeAudioSession() {
        guard audioObservers.isEmpty else { return }
        let center = NotificationCenter.default
        audioObservers.append(center.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: AVAudioSession.sharedInstance(),
            queue: .main
        ) { [weak self] notification in
            Task { @MainActor [weak self] in self?.handleInterruption(notification) }
        })
        audioObservers.append(center.addObserver(
            forName: AVAudioSession.routeChangeNotification,
            object: AVAudioSession.sharedInstance(),
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in self?.updateRoute() }
        })
    }

    private func handleInterruption(_ notification: Notification) {
        guard let rawType = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: rawType) else { return }
        switch type {
        case .began:
            if synthesizer.pauseSpeaking(at: .immediate) { playback = .paused }
        case .ended:
            let rawOptions = notification.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
            let options = AVAudioSession.InterruptionOptions(rawValue: rawOptions)
            if options.contains(.shouldResume), playback == .paused {
                playback = synthesizer.continueSpeaking() ? .speaking : .idle
            }
        @unknown default:
            break
        }
    }

    private func configureAudio() {
        observeAudioSession()
        let audio = AVAudioSession.sharedInstance()
        try? audio.setCategory(.playback, mode: .spokenAudio, options: [.allowBluetoothA2DP, .duckOthers])
        try? audio.setActive(true, options: .notifyOthersOnDeactivation)
        updateRoute()
    }

    private func updateRoute() {
        let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
        outputName = outputs.first?.portName ?? "Ieșirea audio selectată de iPhone"
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        let utteranceID = ObjectIdentifier(utterance)
        Task { @MainActor [weak self] in self?.finish(utteranceID) }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        let utteranceID = ObjectIdentifier(utterance)
        Task { @MainActor [weak self] in self?.finish(utteranceID) }
    }

    private func finish(_ utteranceID: ObjectIdentifier) {
        guard activeUtteranceID == utteranceID else { return }
        activeUtteranceID = nil
        playback = .idle
    }
}
