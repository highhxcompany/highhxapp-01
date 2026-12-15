import Foundation

// Used only if the speech code above can't be built on this Mac: voice notes are simply unavailable.
final class VoiceRecorder: NSObject {
    func start(dir: String, done: @escaping (String?) -> Void) {
        done("Voice notes are not available in this build.")
    }
    func stop(discard: Bool) -> String? { return nil }
}

func transcribeFile(_ path: String, _ localeId: String, _ done: @escaping (String?, String?) -> Void) {
    done(nil, "Speech to text is not available in this build.")
}
