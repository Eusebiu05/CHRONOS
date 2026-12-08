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

    override init() {
        super.init()
        synthesizer.delegate = self
        configureAudio()
    }

    func speak(_ text: String) {
        guard !text.isEmpty else { return }
        if synthesizer.isSpeaking { synthesizer.stopSpeaking(at: .immediate) }
        configureAudio()
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = AVSpeechSynthesisVoice(language: "ro-RO")
        voiceAvailable = utterance.voice != nil
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.91
        utterance.pitchMultiplier = 0.92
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
        synthesizer.stopSpeaking(at: .immediate)
        playback = .idle
    }

    private func configureAudio() {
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
        Task { @MainActor [weak self] in self?.playback = .idle }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor [weak self] in self?.playback = .idle }
    }
}
