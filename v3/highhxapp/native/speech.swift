import AVFoundation
import Speech

// Voice notes: records to ~/Notes/_assets and turns speech into text.
final class VoiceRecorder: NSObject {
    var recorder: AVAudioRecorder? = nil
    var fileURL: URL? = nil

    // done(nil) = recording started, done("message") = could not start
    func start(dir: String, done: @escaping (String?) -> Void) {
        AVCaptureDevice.requestAccess(for: .audio) { granted in
            DispatchQueue.main.async {
                if !granted {
                    done("Microphone is off for highhxapp. Turn it on in System Settings > Privacy & Security > Microphone.")
                    return
                }
                try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
                let f = DateFormatter()
                f.dateFormat = "yyyyMMdd-HHmmss"
                let url = URL(fileURLWithPath: dir + "/voice-" + f.string(from: Date()) + ".m4a")
                let settings: [String: Any] = [
                    AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
                    AVSampleRateKey: 44100.0,
                    AVNumberOfChannelsKey: 1,
                    AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue
                ]
                do {
                    let r = try AVAudioRecorder(url: url, settings: settings)
                    if r.record() {
                        self.recorder = r
                        self.fileURL = url
                        done(nil)
                    } else {
                        done("Could not start recording.")
                    }
                } catch {
                    done("Could not start recording: \(error.localizedDescription)")
                }
            }
        }
    }

    // returns the file name that was saved
    func stop(discard: Bool) -> String? {
        guard let r = recorder, let u = fileURL else { return nil }
        r.stop()
        recorder = nil
        fileURL = nil
        if discard {
            try? FileManager.default.removeItem(at: u)
            return nil
        }
        return u.lastPathComponent
    }
}

var jotSpeechTask: SFSpeechRecognitionTask? = nil

// done(text, errorMessage)
func transcribeFile(_ path: String, _ localeId: String, _ done: @escaping (String?, String?) -> Void) {
    SFSpeechRecognizer.requestAuthorization { status in
        DispatchQueue.main.async {
            if status != .authorized {
                done(nil, "Speech recognition is off for highhxapp (System Settings > Privacy & Security > Speech Recognition).")
                return
            }
            guard let rec = SFSpeechRecognizer(locale: Locale(identifier: localeId)), rec.isAvailable else {
                done(nil, "Speech recognition is not available for this language right now.")
                return
            }
            let req = SFSpeechURLRecognitionRequest(url: URL(fileURLWithPath: path))
            req.shouldReportPartialResults = false
            var finished = false
            jotSpeechTask = rec.recognitionTask(with: req) { result, error in
                if finished { return }
                if let r = result, r.isFinal {
                    finished = true
                    let t = r.bestTranscription.formattedString
                    done(t.isEmpty ? nil : t, t.isEmpty ? "No speech was found." : nil)
                } else if let e = error {
                    finished = true
                    done(nil, "Could not write out the speech: \(e.localizedDescription)")
                }
            }
        }
    }
}
