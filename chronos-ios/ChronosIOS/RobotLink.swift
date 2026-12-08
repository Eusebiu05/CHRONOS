import Foundation
import Observation

@MainActor
@Observable
final class RobotLink {
    enum State: Equatable {
        case disconnected, connecting, connected, failed(String)
    }

    var state: State = .disconnected
    private var socket: URLSessionWebSocketTask?
    private var session: URLSession?

    var isConnected: Bool { state == .connected }

    func connect(endpoint: String) {
        disconnect()
        guard let url = URL(string: endpoint), ["ws", "wss"].contains(url.scheme?.lowercased() ?? ""), url.host != nil else {
            state = .failed("Adaugă adresa WebSocket a punții robotului.")
            return
        }

        state = .connecting
        let configuration = URLSessionConfiguration.default
        configuration.waitsForConnectivity = false
        let session = URLSession(configuration: configuration)
        let socket = session.webSocketTask(with: url)
        self.session = session
        self.socket = socket
        socket.resume()

        Task {
            do {
                try await send(name: "stop", args: [:], over: socket)
                guard self.socket === socket else { return }
                state = .connected
                await receive(from: socket)
            } catch {
                guard self.socket === socket else { return }
                state = .failed("Robotul nu răspunde la adresa introdusă.")
            }
        }
    }

    func speak(_ text: String) {
        guard isConnected, let socket else { return }
        let safeText = String(text.prefix(200))
        Task {
            do {
                try await send(name: "speak", args: ["text": safeText], over: socket)
            } catch {
                if self.socket === socket { state = .failed("Legătura cu boxa robotului s-a întrerupt.") }
            }
        }
    }

    func sendStop() {
        guard isConnected, let socket else { return }
        Task {
            do {
                try await send(name: "stop", args: [:], over: socket)
            } catch {
                if self.socket === socket { state = .failed("Comanda STOP nu a putut fi trimisă.") }
            }
        }
    }

    func disconnect() {
        socket?.cancel(with: .goingAway, reason: nil)
        session?.invalidateAndCancel()
        socket = nil
        session = nil
        state = .disconnected
    }

    private func send(name: String, args: [String: String], over socket: URLSessionWebSocketTask) async throws {
        let message: [String: Any] = [
            "v": 1,
            "id": UUID().uuidString,
            "type": "cmd",
            "name": name,
            "args": args
        ]
        let data = try JSONSerialization.data(withJSONObject: message)
        try await socket.send(.string(String(decoding: data, as: UTF8.self)))
    }

    private func receive(from socket: URLSessionWebSocketTask) async {
        while self.socket === socket {
            do {
                _ = try await socket.receive()
            } catch {
                guard self.socket === socket else { return }
                state = .failed("Legătura cu robotul s-a închis.")
                return
            }
        }
    }
}
