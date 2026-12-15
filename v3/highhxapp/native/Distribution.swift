import Cocoa
#if HIGHHX_SPARKLE
import Sparkle
#endif
final class DistributionUpdates:NSObject {
    let mode=Bundle.main.object(forInfoDictionaryKey:"HIGHHXDistribution") as? String ?? "local"
    #if HIGHHX_SPARKLE
    private lazy var controller=SPUStandardUpdaterController(startingUpdater:false,updaterDelegate:self,userDriverDelegate:nil)
    private var feeds:[String:String] {
        var values=[String:String]()
        for (label,key) in [("Stable","SUFeedURL"),("Beta","HIGHHXBetaFeed"),("Nightly","HIGHHXNightlyFeed")] {
            values[label]=Bundle.main.object(forInfoDictionaryKey:key) as? String
        }
        return values
    }
    private var channel:String {
        let name=UserDefaults.standard.string(forKey:"releaseChannel") ?? "Stable"
        return feeds[name] == nil ? "Stable" : name
    }
    @objc func selectChannel(_ item:NSMenuItem) {
        guard feeds[item.title] != nil else {return}
        UserDefaults.standard.set(item.title,forKey:"releaseChannel")
        for entry in item.menu?.items ?? [] {entry.state=entry===item ? .on:.off}
        controller.updater.clearFeedURLFromUserDefaults()
        controller.updater.resetUpdateCycleAfterShortDelay()
    }
    @objc func automatic(_ item:NSMenuItem) {
        controller.updater.automaticallyChecksForUpdates.toggle()
        item.state=controller.updater.automaticallyChecksForUpdates ? .on:.off
    }
    #endif
    func install(_ menu:NSMenu) {
        guard mode != "local" else {return}
        let item=menu.addItem(withTitle:"Check for Updates…",action:#selector(check),keyEquivalent:"")
        item.target=self
        #if HIGHHX_SPARKLE
        controller.startUpdater()
        let auto=menu.addItem(withTitle:"Check automatically",action:#selector(automatic(_:)),keyEquivalent:"")
        auto.target=self
        auto.state=controller.updater.automaticallyChecksForUpdates ? .on:.off
        let channels=NSMenu()
        for name in ["Stable","Beta","Nightly"] where feeds[name] != nil {
            let option=channels.addItem(withTitle:name,action:#selector(selectChannel(_:)),keyEquivalent:"")
            option.target=self
            option.state=channel==name ? .on:.off
        }
        menu.addItem(withTitle:"Update channel",action:nil,keyEquivalent:"").submenu=channels
        #endif
    }
    @objc func check() {
        #if HIGHHX_SPARKLE
        controller.checkForUpdates(nil)
        #else
        if mode=="store",let url=URL(string:"macappstore://showUpdatesPage"){NSWorkspace.shared.open(url)}
        #endif
    }
}
#if HIGHHX_SPARKLE
extension DistributionUpdates:SPUUpdaterDelegate {
    func feedURLString(for updater:SPUUpdater)->String? {feeds[channel]}
}
#endif

#if canImport(StoreKit)
import StoreKit
// Only the future authenticated billing coordinator may request these operations.
@available(macOS 12.0,*)
enum StoreReceipts {
    static func restore(productIDs:Set<String>,userInitiated:Bool) async throws -> [String] {
        if userInitiated {try await AppStore.sync()}
        var receipts=[String]()
        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction)=result,productIDs.contains(transaction.productID),
                  transaction.revocationDate==nil,!transaction.isUpgraded,
                  transaction.expirationDate.map({$0>Date()}) ?? true else {continue}
            receipts.append(result.jwsRepresentation)
        }
        return receipts
    }
}
#endif
