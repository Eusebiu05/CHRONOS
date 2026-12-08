import ARKit
import SwiftUI
import UIKit

struct ExperienceView: View {
    @State private var store = ExperienceStore()
    @State private var narrator = NarrationController()
    @State private var robot = RobotLink()
    @State private var showRobotSheet = false
    @State private var showStorySheet = false
    @State private var robotEndpoint = UserDefaults.standard.string(forKey: "chronos.robot.endpoint") ?? ""
    @State private var resetToken = 0

    var body: some View {
        ZStack {
            Color.chronosNight.ignoresSafeArea()
            switch store.stage {
            case .introduction:
                introduction
            case .augmentedReality:
                immersiveExperience(isAR: true)
            case .spatialModel:
                immersiveExperience(isAR: false)
            }
        }
        .preferredColorScheme(.dark)
        .statusBarHidden(store.stage != .introduction)
        .sheet(isPresented: $showRobotSheet) {
            RobotConnectionSheet(link: robot, endpoint: $robotEndpoint)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 10) {
                Circle().fill(Color.chronosGold).frame(width: 8, height: 8)
                Text("MUZEU SPATIAL · BUCOVINA")
                    .font(.system(size: 11, weight: .semibold, design: .rounded))
                    .tracking(2.2)
                    .foregroundStyle(Color.chronosGold)
            }

            Spacer(minLength: 44)

            SiegeEmblem()
                .frame(maxWidth: 350)
                .frame(height: 230)
                .accessibilityHidden(true)

            Text("CHRONOS")
                .font(.system(size: 14, weight: .medium, design: .rounded))
                .tracking(5.5)
                .foregroundStyle(Color.chronosGold)
                .padding(.top, 36)

            Text("Asediul Cetății\nde Scaun")
                .font(.system(size: 42, weight: .regular, design: .serif))
                .lineSpacing(1)
                .foregroundStyle(Color.chronosIvory)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 10)

            Text("Suceava · vara 1476")
                .font(.system(size: 16, weight: .medium, design: .rounded))
                .foregroundStyle(Color.chronosIvory.opacity(0.65))
                .padding(.top, 12)

            Spacer(minLength: 36)

            if let error = store.story.loadError {
                Label(error, systemImage: "exclamationmark.triangle")
                    .font(.footnote)
                    .foregroundStyle(.orange)
                    .padding(.bottom, 14)
            }

            Button {
                Task {
                    await store.begin()
                    if let act = store.currentAct { narrator.speak(act.narration) }
                }
            } label: {
                HStack {
                    Text("Începe experiența")
                    Spacer()
                    Image(systemName: "arrow.right")
                }
                .font(.system(size: 16, weight: .semibold, design: .rounded))
                .foregroundStyle(Color.chronosNight)
                .padding(.horizontal, 22)
                .frame(height: 58)
                .background(Color.chronosGold, in: Capsule())
            }
            .buttonStyle(.plain)
            .disabled(store.story.acts.isEmpty)
            .accessibilityHint("Deschide camera AR dacă este disponibilă, altfel scena 3D interactivă.")

            HStack(spacing: 14) {
                Label("4 acte", systemImage: "timeline.selection")
                Circle().fill(Color.chronosIvory.opacity(0.28)).frame(width: 3, height: 3)
                Label("AR sau scenă 3D", systemImage: "view.3d")
                Circle().fill(Color.chronosIvory.opacity(0.28)).frame(width: 3, height: 3)
                Label("Voce română", systemImage: "waveform")
            }
            .font(.system(size: 10, weight: .medium, design: .rounded))
            .foregroundStyle(Color.chronosIvory.opacity(0.55))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .padding(.top, 18)
            .padding(.bottom, 16)
        }
        .padding(.horizontal, 28)
        .frame(maxWidth: 580)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            LinearGradient(
                colors: [Color.chronosNight, Color(red: 0.10, green: 0.12, blue: 0.12), Color.chronosNight],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()
        }
    }

    private func immersiveExperience(isAR: Bool) -> some View {
        ZStack {
            ChronosARView(
                mode: isAR ? .tracking : .preview,
                act: store.currentAct,
                sceneScale: store.sceneScale,
                sceneRotation: store.sceneRotation,
                manualPlacementRequested: store.manualPlacementRequested,
                resetToken: resetToken,
                onTracking: { state, position in store.reportTracking(state, position: position) },
                onProximity: { index in
                    guard index > store.actIndex else { return }
                    store.selectAct(index)
                    if let act = store.currentAct { narrator.speak(act.narration) }
                }
            )
            .ignoresSafeArea()
            .gesture(
                DragGesture(minimumDistance: 18)
                    .onEnded { value in
                        guard !isAR else { return }
                        store.rotateScene(by: Float(value.translation.width / 180))
                    }
            )

            VStack(spacing: 0) {
                topBar(isAR: isAR)
                trackingBanner(isAR: isAR)
                Spacer(minLength: 16)
                if let act = store.currentAct {
                    experienceControls(act: act, isAR: isAR)
                }
            }
            .padding(.horizontal, 18)
            .padding(.top, 8)
            .padding(.bottom, 8)
        }
        .sheet(isPresented: $showStorySheet) {
            if let act = store.currentAct {
                StoryDetailSheet(act: act)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            }
        }
    }

    private func topBar(isAR: Bool) -> some View {
        HStack(alignment: .center) {
            VStack(alignment: .leading, spacing: 3) {
                Text("CHRONOS")
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .tracking(2.5)
                    .foregroundStyle(Color.chronosGold)
                Text("SUCEAVA · 1476")
                    .font(.system(size: 9, weight: .semibold, design: .rounded))
                    .tracking(1.7)
                    .foregroundStyle(Color.chronosIvory.opacity(0.68))
            }
            Spacer()
            Button {
                showRobotSheet = true
            } label: {
                Label(robot.isConnected ? "Boxă conectată" : "Robot", systemImage: robot.isConnected ? "speaker.wave.2" : "point.3.connected.trianglepath.dotted")
                    .font(.system(size: 11, weight: .medium, design: .rounded))
                    .labelStyle(.titleAndIcon)
                    .padding(.horizontal, 13)
                    .frame(height: 40)
                    .chronosGlass(Capsule())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(robot.isConnected ? "Setări boxă robot conectat" : "Conectează opțional boxa robotului")

            if robot.isConnected {
                Button {
                    robot.sendStop()
                } label: {
                    Image(systemName: "stop.fill")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 40, height: 40)
                        .background(Color.red.opacity(0.8), in: Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("STOP robot")
            }

            if !isAR && store.capabilities.imageTracking {
                Button {
                    if store.cameraPermissionDenied {
                        guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
                        UIApplication.shared.open(url)
                    } else {
                        Task {
                            await store.begin()
                            if let act = store.currentAct { narrator.speak(act.narration) }
                        }
                    }
                } label: {
                    Image(systemName: "camera.viewfinder")
                        .font(.system(size: 15, weight: .medium))
                        .frame(width: 40, height: 40)
                        .chronosGlass(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(store.cameraPermissionDenied ? "Deschide configurările camerei" : "Încearcă din nou modul AR")
            }
        }
    }

    @ViewBuilder
    private func trackingBanner(isAR: Bool) -> some View {
        if isAR {
            HStack(spacing: 8) {
                Circle()
                    .fill(store.tracking == .tracked ? Color.green : store.tracking == .lost ? Color.orange : Color.chronosGold)
                    .frame(width: 6, height: 6)
                Text(trackingTitle)
                    .font(.system(size: 11, weight: .medium, design: .rounded))
                Spacer(minLength: 10)
                Text(capabilityTitle)
                    .font(.system(size: 9, weight: .medium, design: .rounded))
                    .foregroundStyle(Color.chronosIvory.opacity(0.65))
            }
            .foregroundStyle(Color.chronosIvory)
            .padding(.horizontal, 13)
            .frame(minHeight: 36)
            .chronosGlass(Capsule())
            .padding(.top, 12)
        } else {
            HStack(spacing: 7) {
                Image(systemName: "view.3d")
                Text("Scenă 3D interactivă · fără cameră")
            }
            .font(.system(size: 11, weight: .medium, design: .rounded))
            .foregroundStyle(Color.chronosIvory)
            .padding(.horizontal, 13)
            .frame(height: 36)
            .chronosGlass(Capsule())
            .padding(.top, 12)
        }
    }

    private var trackingTitle: String {
        switch store.tracking {
        case .waiting: "Pornește camera"
        case .searching: store.manualPlacementRequested ? "Atinge podeaua pentru calibrare" : "Caută markerul de 120 mm pe robot"
        case .tracked: "Robot urmărit prin marker"
        case .lost: "Marker pierdut · scena rămâne ancorată"
        case .manual: "Origine calibrată manual"
        case .unavailable: "Urmărire indisponibilă"
        }
    }

    private var capabilityTitle: String {
        var features: [String] = []
        if store.capabilities.lidarMesh { features.append("LiDAR și mesh") }
        if store.capabilities.sceneDepth { features.append("profunzime") }
        if store.capabilities.personDepth { features.append("occluzie persoane") }
        return features.isEmpty ? "Fără LiDAR · estimare plan" : features.joined(separator: " · ")
    }

    private func experienceControls(act: StoryAct, isAR: Bool) -> some View {
        VStack(alignment: .leading, spacing: 13) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("ACT \(act.id + 1) / 4")
                    .font(.system(size: 9, weight: .bold, design: .rounded))
                    .tracking(1.8)
                    .foregroundStyle(Color.chronosGold)
                Text(act.chapterDate)
                    .font(.system(size: 10, weight: .medium, design: .rounded))
                    .foregroundStyle(Color.chronosIvory.opacity(0.62))
                Spacer()
                Button {
                    showStorySheet = true
                } label: {
                    Image(systemName: "text.alignleft")
                        .font(.system(size: 14, weight: .medium))
                        .frame(width: 34, height: 34)
                        .chronosGlass(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Citește textul integral și sursele actului")
            }

            Text(act.title)
                .font(.system(size: 27, weight: .regular, design: .serif))
                .foregroundStyle(Color.chronosIvory)
                .lineLimit(2)
                .minimumScaleFactor(0.8)

            if act.id == 1 {
                Label("Fă un pas înapoi, dacă spațiul este liber.", systemImage: "figure.walk")
                    .font(.system(size: 10, weight: .medium, design: .rounded))
                    .foregroundStyle(Color.chronosGold)
            }

            HStack(spacing: 6) {
                Image(systemName: act.id == 0 ? "waveform" : "person.crop.circle")
                Text(act.voiceTitle)
                Text("·")
                Text(act.needsReview ? "conținutul CHRONOS necesită revizie istorică" : "surse CHRONOS")
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
            .font(.system(size: 9, weight: .medium, design: .rounded))
            .foregroundStyle(Color.chronosIvory.opacity(0.58))

            Text("Cetatea este o scenă procedurală stilizată, nu o reconstrucție arheologică exactă.")
                .font(.system(size: 9, weight: .regular, design: .rounded))
                .foregroundStyle(Color.chronosIvory.opacity(0.48))
                .lineLimit(1)
                .minimumScaleFactor(0.82)

            actTimeline

            HStack(spacing: 10) {
                Button {
                    switch narrator.playback {
                    case .idle: narrator.speak(act.narration)
                    case .speaking, .paused: narrator.pauseOrResume()
                    }
                } label: {
                    Label(primaryNarrationTitle, systemImage: narrator.playback == .speaking ? "pause.fill" : "play.fill")
                        .font(.system(size: 13, weight: .semibold, design: .rounded))
                        .foregroundStyle(Color.chronosNight)
                        .frame(maxWidth: .infinity)
                        .frame(height: 48)
                        .background(Color.chronosGold, in: Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Redă sau pune pe pauză narațiunea pe ieșirea audio selectată de iPhone.")

                if narrator.playback != .idle {
                    Button {
                        narrator.stop()
                    } label: {
                        Image(systemName: "stop.fill")
                            .font(.system(size: 13, weight: .bold))
                            .frame(width: 48, height: 48)
                            .chronosGlass(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Oprește imediat narațiunea telefonului")
                }

                if robot.isConnected {
                    Button {
                        robot.speak(act.narration)
                    } label: {
                        Image(systemName: "speaker.wave.2.fill")
                            .font(.system(size: 14, weight: .semibold))
                            .frame(width: 48, height: 48)
                            .chronosGlass(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Trimite textul actului la boxa robotului")
                }
            }

            if isAR && store.tracking != .tracked && store.tracking != .manual {
                HStack(spacing: 8) {
                    Button {
                        store.requestManualPlacement()
                    } label: {
                        Label("Calibrează manual", systemImage: "scope")
                            .font(.system(size: 11, weight: .medium, design: .rounded))
                    }
                    .buttonStyle(.plain)

                    Spacer()

                    Button {
                        store.stage = .spatialModel
                        narrator.stop()
                    } label: {
                        Text("Continuă în 3D")
                            .font(.system(size: 11, weight: .medium, design: .rounded))
                    }
                    .buttonStyle(.plain)
                }
                .foregroundStyle(Color.chronosIvory.opacity(0.76))
            }

            if isAR {
                HStack(spacing: 9) {
                    Text("SCENĂ")
                        .font(.system(size: 8, weight: .bold, design: .rounded))
                        .tracking(1.2)
                        .foregroundStyle(Color.chronosIvory.opacity(0.55))
                    Button("−") { store.adjustScene(by: -0.1) }
                        .accessibilityLabel("Micșorează scena")
                    Text("\(store.sceneScale, specifier: "%.1f")×")
                        .monospacedDigit()
                        .frame(minWidth: 36)
                        .accessibilityLabel("Scara scenei")
                    Button("+") { store.adjustScene(by: 0.1) }
                        .accessibilityLabel("Mărește scena")
                    Spacer()
                    Button {
                        store.resetScene()
                        resetToken += 1
                    } label: {
                        Label("Recalibrează", systemImage: "arrow.counterclockwise")
                    }
                    .accessibilityHint("Caută din nou markerul robotului sau permite plasarea manuală.")
                }
                .font(.system(size: 10, weight: .medium, design: .rounded))
                .foregroundStyle(Color.chronosIvory.opacity(0.85))
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 17)
        .padding(.top, 14)
        .padding(.bottom, 13)
        .background {
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .fill(.ultraThinMaterial)
                .overlay {
                    RoundedRectangle(cornerRadius: 24, style: .continuous)
                        .strokeBorder(Color.chronosIvory.opacity(0.10), lineWidth: 1)
                }
        }
        .padding(.bottom, 4)
    }

    private var actTimeline: some View {
        HStack(spacing: 0) {
            ForEach(store.story.acts) { act in
                Button {
                    narrator.stop()
                    store.selectAct(act.id)
                    narrator.speak(act.narration)
                } label: {
                    VStack(spacing: 5) {
                        HStack(spacing: 0) {
                            Rectangle()
                                .fill(act.id == 0 ? Color.clear : Color.chronosIvory.opacity(0.22))
                                .frame(height: 1)
                            Circle()
                                .fill(store.actIndex == act.id ? Color.chronosGold : Color.chronosIvory.opacity(0.42))
                                .frame(width: store.actIndex == act.id ? 9 : 6, height: store.actIndex == act.id ? 9 : 6)
                            Rectangle()
                                .fill(act.id == store.story.acts.count - 1 ? Color.clear : Color.chronosIvory.opacity(0.22))
                                .frame(height: 1)
                        }
                        Text(String(format: "%02d", act.id + 1))
                            .font(.system(size: 9, weight: store.actIndex == act.id ? .bold : .medium, design: .rounded))
                            .foregroundStyle(store.actIndex == act.id ? Color.chronosGold : Color.chronosIvory.opacity(0.56))
                    }
                    .frame(maxWidth: .infinity)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Actul \(act.id + 1): \(act.title)")
                .accessibilityAddTraits(store.actIndex == act.id ? .isSelected : [])
            }
        }
    }

    private var primaryNarrationTitle: String {
        switch narrator.playback {
        case .idle: "Ascultă pe \(narrator.outputName)"
        case .speaking: "Pauză"
        case .paused: "Continuă"
        }
    }
}

private struct RobotConnectionSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Bindable var link: RobotLink
    @Binding var endpoint: String

    var body: some View {
        NavigationStack {
            Form {
                Section("Boxa robotului · opțional") {
                    TextField("ws://adresa-puntii:port", text: $endpoint)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                        .accessibilityLabel("Adresa WebSocket a punții robotului")

                    HStack {
                        Circle()
                            .fill(link.isConnected ? Color.green : Color.secondary)
                            .frame(width: 8, height: 8)
                        Text(robotStateTitle)
                            .font(.subheadline)
                    }

                    if case let .failed(message) = link.state {
                        Text(message)
                            .font(.footnote)
                            .foregroundStyle(.orange)
                    }

                    Text("Conectarea trimite doar STOP pentru verificare. Textul ajunge la robot numai după apăsarea butonului cu difuzor din act. Nicio comandă de deplasare nu este trimisă.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }

                Section {
                    if link.isConnected {
                        Button("Deconectează") { link.disconnect() }
                            .foregroundStyle(.red)
                    } else {
                        Button {
                            UserDefaults.standard.set(endpoint, forKey: "chronos.robot.endpoint")
                            link.connect(endpoint: endpoint)
                        } label: {
                            HStack {
                                Text("Conectează și trimite STOP")
                                Spacer()
                                if link.state == .connecting { ProgressView() }
                            }
                        }
                        .disabled(link.state == .connecting)
                    }
                }
            }
            .navigationTitle("Legătura robotului")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Gata") { dismiss() }
                }
            }
        }
    }

    private var robotStateTitle: String {
        switch link.state {
        case .disconnected: "Deconectat · experiența AR funcționează independent"
        case .connecting: "Verific legătura sigură…"
        case .connected: "Conectat la puntea robotului"
        case .failed: "Indisponibil · poți continua pe iPhone"
        }
    }
}

private struct StoryDetailSheet: View {
    let act: StoryAct

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text(act.title)
                        .font(.system(size: 30, weight: .regular, design: .serif))
                    Label("Text preluat din catalogul istoric CHRONOS", systemImage: "text.book.closed")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.chronosGold)
                    Text(act.narration)
                        .font(.body)
                        .lineSpacing(6)
                        .foregroundStyle(Color.chronosIvory.opacity(0.9))
                    Text("Personajul străjerului este ficțional. Textul nu este un citat istoric. Sursa proiectului marchează acest conținut ca necesitând revizie istorică.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    Text("Geometria cetății este procedurală și orientativă; nu reprezintă o reconstrucție arheologică exactă.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)

                    if !act.sourceTitles.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("SURSE ÎN CATALOGUL CHRONOS")
                                .font(.system(size: 10, weight: .bold, design: .rounded))
                                .tracking(1.4)
                                .foregroundStyle(Color.chronosGold)
                            ForEach(Array(act.sourceTitles.enumerated()), id: \.offset) { item in
                                Label(item.element, systemImage: "link")
                                    .font(.footnote)
                                    .foregroundStyle(Color.chronosIvory.opacity(0.78))
                            }
                        }
                    }
                }
                .frame(maxWidth: 650, alignment: .leading)
                .padding(24)
            }
            .navigationTitle(act.chapterDate)
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

private struct SiegeEmblem: View {
    var body: some View {
        Canvas { context, size in
            let width = size.width
            let height = size.height
            let ground = Path { path in
                path.move(to: CGPoint(x: 0, y: height * 0.83))
                path.addCurve(to: CGPoint(x: width, y: height * 0.83), control1: CGPoint(x: width * 0.28, y: height * 0.73), control2: CGPoint(x: width * 0.72, y: height * 0.91))
            }
            context.stroke(ground, with: .color(Color.chronosGold.opacity(0.54)), lineWidth: 1)

            var wall = Path()
            wall.move(to: CGPoint(x: width * 0.15, y: height * 0.82))
            wall.addLine(to: CGPoint(x: width * 0.15, y: height * 0.40))
            wall.addLine(to: CGPoint(x: width * 0.22, y: height * 0.40))
            wall.addLine(to: CGPoint(x: width * 0.22, y: height * 0.34))
            wall.addLine(to: CGPoint(x: width * 0.29, y: height * 0.34))
            wall.addLine(to: CGPoint(x: width * 0.29, y: height * 0.40))
            wall.addLine(to: CGPoint(x: width * 0.71, y: height * 0.40))
            wall.addLine(to: CGPoint(x: width * 0.71, y: height * 0.34))
            wall.addLine(to: CGPoint(x: width * 0.78, y: height * 0.34))
            wall.addLine(to: CGPoint(x: width * 0.78, y: height * 0.40))
            wall.addLine(to: CGPoint(x: width * 0.85, y: height * 0.40))
            wall.addLine(to: CGPoint(x: width * 0.85, y: height * 0.82))
            wall.closeSubpath()
            context.fill(wall, with: .color(Color.chronosIvory.opacity(0.035)))
            context.stroke(wall, with: .color(Color.chronosIvory.opacity(0.74)), lineWidth: 1.3)

            for x in [0.09, 0.91] {
                let tower = CGRect(x: width * x - 12, y: height * 0.22, width: 24, height: height * 0.62)
                context.stroke(Path(roundedRect: tower, cornerRadius: 10), with: .color(Color.chronosGold.opacity(0.8)), lineWidth: 1.3)
                let cap = Path { path in
                    path.move(to: CGPoint(x: tower.minX - 3, y: tower.minY + 2))
                    path.addLine(to: CGPoint(x: tower.midX, y: tower.minY - 13))
                    path.addLine(to: CGPoint(x: tower.maxX + 3, y: tower.minY + 2))
                }
                context.stroke(cap, with: .color(Color.chronosGold.opacity(0.8)), lineWidth: 1.3)
            }

            let gate = CGRect(x: width * 0.43, y: height * 0.60, width: width * 0.14, height: height * 0.23)
            context.stroke(Path(roundedRect: gate, cornerRadius: 18), with: .color(Color.chronosGold.opacity(0.8)), lineWidth: 1.2)
            let horizon = Path { path in
                path.move(to: CGPoint(x: width * 0.35, y: height * 0.94))
                path.addLine(to: CGPoint(x: width * 0.5, y: height * 0.83))
                path.addLine(to: CGPoint(x: width * 0.65, y: height * 0.94))
            }
            context.stroke(horizon, with: .color(Color.chronosGold.opacity(0.38)), lineWidth: 1)
        }
        .accessibilityLabel("Ilustrație liniară stilizată a unei cetăți")
    }
}

private extension Color {
    static let chronosNight = Color(red: 0.055, green: 0.067, blue: 0.075)
    static let chronosIvory = Color(red: 0.93, green: 0.91, blue: 0.84)
    static let chronosGold = Color(red: 0.77, green: 0.60, blue: 0.33)
}

private extension View {
    @ViewBuilder
    func chronosGlass<S: Shape>(_ shape: S) -> some View {
        if #available(iOS 26.0, *) {
            self.glassEffect(.regular, in: shape)
        } else {
            self.background(.ultraThinMaterial, in: shape)
        }
    }
}
