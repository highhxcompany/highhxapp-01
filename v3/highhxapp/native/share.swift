import Cocoa
import UniformTypeIdentifiers

@objc(HighHXShareController)
final class HighHXShareController: NSViewController {
    private var started = false
    override func loadView() {
        let label = NSTextField(labelWithString: "Saving the shared item to HIGHHXAPP…")
        label.alignment = .center
        label.frame = NSRect(x: 12, y: 30, width: 326, height: 25)
        view = NSView(frame: NSRect(x: 0, y: 0, width: 350, height: 84))
        view.addSubview(label)
    }
    override func viewDidAppear() {
        super.viewDidAppear()
        guard !started, let context = extensionContext else { return }
        started = true
        let providers = context.inputItems.compactMap { $0 as? NSExtensionItem }.flatMap { $0.attachments ?? [] }
        let types = [UTType.url.identifier, UTType.plainText.identifier]
        guard let provider = providers.first(where: { item in types.contains(where: item.hasItemConformingToTypeIdentifier) }),
              let type = types.first(where: provider.hasItemConformingToTypeIdentifier) else {
            fail(context, "Share a web link or plain text.")
            return
        }
        provider.loadItem(forTypeIdentifier: type, options: nil) { value, error in
            let text = (value as? URL)?.absoluteString ?? (value as? String)
            DispatchQueue.main.async {
                do {
                    if let error = error { throw error }
                    guard let text = text, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                          text.utf8.count <= 512 * 1024,
                          let group = Bundle.main.object(forInfoDictionaryKey: "HIGHHXShareGroup") as? String,
                          let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else {
                        self.fail(context, "Shared item is too large or the HIGHHXAPP app group is unavailable.")
                        return
                    }
                    let directory = container.appendingPathComponent("ShareInbox", isDirectory: true)
                    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                    let id = UUID().uuidString.lowercased()
                    let data = try JSONEncoder().encode(["id": id, "text": text])
                    try data.write(to: directory.appendingPathComponent(id + ".json"), options: .atomic)
                    context.completeRequest(returningItems: [], completionHandler: nil)
                } catch { context.cancelRequest(withError: error) }
            }
        }
    }
    private func fail(_ context: NSExtensionContext, _ message: String) {
        context.cancelRequest(withError: NSError(domain: "HIGHHXAPP.Share", code: 1,
            userInfo: [NSLocalizedDescriptionKey: message]))
    }
}
