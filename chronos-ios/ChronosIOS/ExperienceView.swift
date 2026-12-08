import ARKit
import SwiftUI
import UIKit

struct ExperienceView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ScaledMetric(relativeTo: .largeTitle) private var introTitleSize: CGFloat = 42
    @ScaledMetric(relativeTo: .title2) private var chapterTitleSize: CGFloat = 23
    @State private var store = ExperienceStore()
    @State private var narrator: NarrationController?
    @State private var robot = RobotLink()
    @State private var showRobotSheet = false
    @State private var showStorySheet = false
    @State private var robotEndpoint = UserDefaults.standard.string(forKey: "chronos.robot.endpoint") ?? ""

    var body: some View {
        ZStack {
            Color.chronosNight.ignoresSafeArea()
            switch store.stage {
            case .introduction:
                introduction
                    .transition(.identity)
                    .zIndex(1)
            case .augmentedReality:
                immersiveExperience(isAR: true)
                    .transition(reduceMotion ? .identity : .opacity)
            case .spatialModel:
                immersiveExperience(isAR: false)
                    .transition(reduceMotion ? .identity : .opacity)
            }
        }
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.55), value: store.stage)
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
                .font(.system(size: introTitleSize, weight: .regular, design: .serif))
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
                    if store.stage == .spatialModel, let act = store.currentAct {
                        speak(act)
                    }
                }
            } label: {
                HStack {
                    if store.isStarting {
                        ProgressView().tint(Color.chronosNight)
                        Text("Pregătesc experiența")
                        Spacer()
                    } else {
                        Text("Începe experiența")
                        Spacer()
                        Image(systemName: "arrow.right")
                    }
                }
                .font(.system(size: 16, weight: .semibold, design: .rounded))
                .foregroundStyle(Color.chronosNight)
                .padding(.horizontal, 22)
                .frame(height: 58)
                .background(Color.chronosGold, in: Capsule())
            }
            .buttonStyle(.plain)
            .disabled(store.story.acts.isEmpty || store.isStarting)
            .accessibilityHint("Deschide camera AR dacă este disponibilă, altfel scena 3D interactivă.")

            Button {
                guard let act = store.currentAct else { return }
                store.useSpatialModel()
                speak(act)
            } label: {
                Label("Explorează cetatea în 3D", systemImage: "view.3d")
                    .font(.system(size: 13, weight: .medium, design: .rounded))
                    .foregroundStyle(Color.chronosIvory.opacity(0.82))
                    .frame(maxWidth: .infinity)
                    .frame(height: 34)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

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
                animationsEnabled: !reduceMotion,
                onTracking: { state, position in store.reportTracking(state, position: position) },
                onPlacement: { ready, placed in
                    let startsStory = placed && !store.worldPlaced && isAR
                    store.reportPlacement(planeReady: ready, worldPlaced: placed)
                    if startsStory, let act = store.currentAct {
                        UIImpactFeedbackGenerator(style: .soft).impactOccurred()
                        speak(act)
                    }
                },
                onSceneTransform: { scale, rotation in store.transformScene(scaleMultiplier: scale, rotationDelta: rotation) },
                onProximity: { index in
                    guard index > store.actIndex else { return }
                    withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.55)) {
                        store.selectAct(index)
                    }
                    if let act = store.currentAct { speak(act) }
                }
            )
            .ignoresSafeArea()
            .id(isAR ? "ar" : "preview")
            .simultaneousGesture(
                DragGesture(minimumDistance: 18)
                    .onEnded { value in
                        guard !isAR else { return }
                        store.rotateScene(by: Float(value.translation.width / 180))
                    }
            )

            if isAR && !store.worldPlaced {
                placementReticle
                    .allowsHitTesting(false)
                    .transition(.opacity)
            }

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

    private var placementReticle: some View {
        VStack(spacing: 10) {
            Spacer(minLength: 0)
            ZStack {
                Circle()
                    .strokeBorder((store.planeReady ? Color.green : Color.chronosGold).opacity(0.9), lineWidth: 1.5)
                    .frame(width: 48, height: 48)
                Circle()
                    .fill(store.planeReady ? Color.green : Color.chronosGold)
                    .frame(width: 5, height: 5)
                Image(systemName: "plus")
                    .font(.system(size: 12, weight: .light))
                    .foregroundStyle(Color.chronosIvory.opacity(0.9))
            }
            .shadow(color: .black.opacity(0.6), radius: 5)
            Text(store.planeReady ? "Atinge pentru a amplasa cetatea" : "Mișcă ușor telefonul pentru a găsi o suprafață")
                .font(.system(size: 11, weight: .medium, design: .rounded))
                .foregroundStyle(Color.chronosIvory)
                .padding(.horizontal, 13)
                .padding(.vertical, 8)
                .chronosGlass(Capsule())
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .animation(.easeInOut(duration: 0.18), value: store.planeReady)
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
            if isAR {
                Button {
                    guard let act = store.currentAct else { return }
                    store.useSpatialModel()
                    speak(act)
                } label: {
                    Label("3D", systemImage: "view.3d")
                        .font(.system(size: 10, weight: .semibold, design: .rounded))
                        .padding(.horizontal, 12)
                        .frame(height: 40)
                        .chronosGlass(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Continuă experiența în scena 3D fără cameră")
            }
            Button {
                showRobotSheet = true
            } label: {
                Label(robot.isConnected ? "Boxă activă" : "Boxă", systemImage: robot.isConnected ? "speaker.wave.2.fill" : "speaker.wave.2")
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
                            if store.stage == .spatialModel, let act = store.currentAct { speak(act) }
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
                    .fill(statusColor)
                    .frame(width: 6, height: 6)
                Text(trackingTitle)
                    .font(.system(size: 11, weight: .medium, design: .rounded))
                Spacer(minLength: 10)
                if store.capabilities.lidarMesh {
                    Label("LiDAR", systemImage: "viewfinder")
                        .font(.system(size: 9, weight: .medium, design: .rounded))
                        .foregroundStyle(Color.chronosIvory.opacity(0.64))
                }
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
        guard store.worldPlaced else {
            return store.planeReady ? "Suprafață găsită · atinge pentru amplasare" : "Caut suprafața potrivită"
        }
        return switch store.tracking {
        case .waiting: "Camera se pregătește"
        case .searching: "Cetatea ancorată · străjerul veghează"
        case .tracked: "Străjerul a ajuns la robot"
        case .lost: "Străjerul veghează din cetate"
        case .manual: "Străjerul veghează din cetate"
        case .unavailable: "Străjerul veghează din cetate"
        }
    }

    private var statusColor: Color {
        if !store.worldPlaced { return store.planeReady ? .green : .chronosGold }
        if store.tracking == .tracked { return .green }
        return store.tracking == .lost ? .orange : .chronosGold
    }

    private func experienceControls(act: StoryAct, isAR: Bool) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Text("ACT \(act.id + 1) / 4")
                    .font(.system(size: 9, weight: .bold, design: .rounded))
                    .tracking(1.6)
                    .foregroundStyle(Color.chronosGold)
                Text(act.chapterDate)
                    .font(.system(size: 10, weight: .medium, design: .rounded))
                    .foregroundStyle(Color.chronosIvory.opacity(0.58))
                Spacer()
                Button {
                    showStorySheet = true
                } label: {
                    Label("Poveste", systemImage: "text.alignleft")
                        .font(.system(size: 10, weight: .medium, design: .rounded))
                        .padding(.horizontal, 11)
                        .frame(height: 34)
                        .chronosGlass(Capsule())
                }
                .buttonStyle(.plain)
                .disabled(isAR && !store.worldPlaced)
                .accessibilityLabel("Citește povestea și sursele actului")
            }

            Text(act.title)
                .font(.system(size: chapterTitleSize, weight: .regular, design: .serif))
                .foregroundStyle(Color.chronosIvory)
                .lineLimit(1)
                .minimumScaleFactor(0.82)
                .contentTransition(.opacity)

            actTimeline
                .disabled(isAR && !store.worldPlaced)
                .opacity(isAR && !store.worldPlaced ? 0.55 : 1)

            HStack(spacing: 9) {
                Button {
                    switch narrationPlayback {
                    case .idle: speak(act)
                    case .speaking, .paused: narrator?.pauseOrResume()
                    }
                } label: {
                    Label(primaryNarrationTitle, systemImage: narrationPlayback == .speaking ? "pause.fill" : "play.fill")
                        .font(.system(size: 11, weight: .semibold, design: .rounded))
                        .foregroundStyle(Color.chronosNight)
                        .padding(.horizontal, 15)
                        .frame(height: 40)
                        .background(Color.chronosGold, in: Capsule())
                }
                .buttonStyle(.plain)
                .disabled(isAR && !store.worldPlaced)
                .accessibilityHint("Redă sau pune pe pauză narațiunea pe ieșirea audio selectată de iPhone.")

                if narrationPlayback != .idle {
                    Button {
                        narrator?.stop()
                    } label: {
                        Image(systemName: "stop.fill")
                            .font(.system(size: 11, weight: .bold))
                            .frame(width: 40, height: 40)
                            .chronosGlass(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Oprește narațiunea")
                }

                if robot.isConnected {
                    Button {
                        robot.speak(act.narration)
                    } label: {
                        Image(systemName: "speaker.wave.2.fill")
                            .font(.system(size: 12, weight: .semibold))
                            .frame(width: 40, height: 40)
                            .chronosGlass(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Redă actul la boxa robotului")
                }

                Spacer(minLength: 0)
                if isAR {
                    HStack(spacing: 2) {
                        Image(systemName: "hand.pinch")
                            .font(.system(size: 10, weight: .medium))
                        Text("\(store.sceneScale, specifier: "%.1f")×")
                            .font(.system(size: 10, weight: .medium, design: .rounded).monospacedDigit())
                            .contentTransition(.numericText())
                    }
                    .foregroundStyle(Color.chronosIvory.opacity(0.7))
                    .accessibilityLabel("Scena la scara \(store.sceneScale, specifier: "%.1f") ori; ciupește pentru a redimensiona și rotește cu două degete")
                }
            }

            if isAR && store.worldPlaced {
                HStack(spacing: 7) {
                    Button("−") { store.adjustScene(by: -0.1) }
                        .accessibilityLabel("Micșorează scena")
                    Text("SCENĂ")
                        .font(.system(size: 8, weight: .bold, design: .rounded))
                        .tracking(1.2)
                        .foregroundStyle(Color.chronosIvory.opacity(0.5))
                    Button("+") { store.adjustScene(by: 0.1) }
                        .accessibilityLabel("Mărește scena")
                    Spacer()
                    Text("Ciupire · rotire cu două degete")
                        .font(.system(size: 9, weight: .medium, design: .rounded))
                        .foregroundStyle(Color.chronosIvory.opacity(0.52))
                }
                .font(.system(size: 10, weight: .medium, design: .rounded))
                .foregroundStyle(Color.chronosIvory.opacity(0.82))
                .buttonStyle(.plain)
                .transition(.opacity.combined(with: .move(edge: .bottom)))
            }
        }
        .padding(.horizontal, 15)
        .padding(.top, 12)
        .padding(.bottom, 11)
        .background {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(.ultraThinMaterial)
                .overlay {
                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .strokeBorder(Color.chronosIvory.opacity(0.1), lineWidth: 1)
                }
        }
        .padding(.bottom, 4)
    }

    private var actTimeline: some View {
        HStack(spacing: 0) {
            ForEach(store.story.acts) { act in
                Button {
                    narrator?.stop()
                    UISelectionFeedbackGenerator().selectionChanged()
                    withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.55)) {
                        store.selectAct(act.id)
                    }
                    speak(act)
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
                            .contentTransition(.numericText())
                    }
                    .frame(maxWidth: .infinity)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Actul \(act.id + 1): \(act.title)")
                .accessibilityAddTraits(store.actIndex == act.id ? .isSelected : [])
                .animation(.spring(response: 0.38, dampingFraction: 0.82), value: store.actIndex)
            }
        }
    }

    private var primaryNarrationTitle: String {
        switch narrationPlayback {
        case .idle: "Ascultă"
        case .speaking: "Pauză"
        case .paused: "Continuă"
        }
    }

    private var narrationPlayback: NarrationController.Playback {
        narrator?.playback ?? .idle
    }

    private func speak(_ act: StoryAct) {
        let controller: NarrationController
        if let narrator {
            controller = narrator
        } else {
            controller = NarrationController()
            narrator = controller
        }
        controller.speak(act)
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
