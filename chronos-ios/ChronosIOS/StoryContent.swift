import Foundation

struct StoryArchive: Decodable {
    let titlu: String
    let capitole: [StoryChapter]
}

struct StoryChapter: Decodable {
    let id: String
    let titlu: String
    let an: String
    let sectiuni: [StorySection]
    let surse: [StorySource]
    let needsReview: Bool
}

struct StorySection: Decodable {
    let titlu: String
    let text: String
}

struct StorySource: Decodable {
    let titlu: String
    let url: String
}

struct StoryAct: Identifiable {
    let id: Int
    let title: String
    let chapterDate: String
    let narration: String
    let sourceTitles: [String]
    let needsReview: Bool
    let stage: Stage

    enum Stage: Int {
        case arrival, defence, siege, dawn
    }

    var voiceTitle: String {
        id == 0 ? "Narator CHRONOS" : "Străjer · personaj ficțional"
    }
}

struct LoadedStory {
    let title: String
    let acts: [StoryAct]
    let loadError: String?
}

enum StoryContent {
    static func load() -> LoadedStory {
        guard let url = Bundle.main.url(forResource: "asediul-sucevei", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let archive = try? JSONDecoder().decode(StoryArchive.self, from: data),
              let siege = archive.capitole.first(where: { $0.id == "asediul" }),
              let aftermath = archive.capitole.first(where: { $0.id == "dupa-asediu" }) else {
            return LoadedStory(
                title: "Asediul Cetății de Scaun",
                acts: [],
                loadError: "Conținutul istoric CHRONOS nu s-a putut încărca."
            )
        }

        func section(_ chapter: StoryChapter, titled title: String) -> StorySection? {
            chapter.sectiuni.first(where: { $0.titlu == title })
        }
        func act(_ id: Int, _ title: String, _ date: String, _ text: String, _ chapter: StoryChapter, _ stage: StoryAct.Stage) -> StoryAct {
            StoryAct(
                id: id,
                title: title,
                chapterDate: date,
                narration: text,
                sourceTitles: chapter.surse.map(\.titlu),
                needsReview: chapter.needsReview,
                stage: stage
            )
        }

        let context = section(siege, titled: "Vestea de la Valea Albă")
        let walls = section(siege, titled: "Zidurile cetății")
        let defenders = section(siege, titled: "Ostașii mei")
        let assault = section(siege, titled: "Asediul")
        let aftermathText = section(aftermath, titled: "După asediu")

        let acts = [
            context.map { act(0, "Vestea de la Valea Albă", siege.an, $0.text, siege, .arrival) },
            (walls != nil && defenders != nil) ? act(1, "Pregătirea apărării", siege.an, "\(walls!.text)\n\n\(defenders!.text)", siege, .defence) : nil,
            assault.map { act(2, "Asediul și rezistența", siege.an, $0.text, siege, .siege) },
            aftermathText.map { act(3, "Retragerea și urmările", aftermath.an, $0.text, aftermath, .dawn) }
        ].compactMap { $0 }

        return LoadedStory(title: "Asediul Cetății de Scaun", acts: acts, loadError: nil)
    }
}
