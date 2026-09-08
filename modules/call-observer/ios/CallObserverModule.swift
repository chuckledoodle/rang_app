import CallKit
import ExpoModulesCore
import UIKit

// The one native module. Its only job: after the user taps the circle, notice
// whether an outgoing call actually began, so the "Did you get to talk to…"
// notification can be kept or cancelled. It never sees the number.
//
// watchForOutgoingCall(maxSeconds) resolves with { observed: true } as soon
// as an outgoing call appears, or { observed: false } when the timer or the
// background task's expiration handler fires first. A background task keeps
// the app alive for whatever iOS grants (typically tens of seconds), which is
// far longer than it takes for a confirmed call sheet to place the call.

public class CallObserverModule: Module {
  private var observer: CXCallObserver?
  private var observerDelegate: OutgoingCallDelegate?
  private var backgroundTask: UIBackgroundTaskIdentifier = .invalid
  private var pending: Promise?
  private var timer: Timer?

  public func definition() -> ModuleDefinition {
    Name("CallObserver")

    AsyncFunction("watchForOutgoingCall") { (maxSeconds: Double, promise: Promise) in
      self.start(maxSeconds: maxSeconds, promise: promise)
    }.runOnQueue(.main)

    AsyncFunction("cancelWatch") { () in
      self.finish(observed: false)
    }.runOnQueue(.main)

    Function("hasActiveCall") { () -> Bool in
      return CXCallObserver().calls.contains { !$0.hasEnded }
    }
  }

  private func start(maxSeconds: Double, promise: Promise) {
    finish(observed: false)
    pending = promise

    let app = UIApplication.shared
    backgroundTask = app.beginBackgroundTask(withName: "rang.callObserver") { [weak self] in
      self?.finish(observed: false)
    }

    let newObserver = CXCallObserver()
    let delegate = OutgoingCallDelegate { [weak self] call in
      if call.isOutgoing && !call.hasEnded {
        self?.finish(observed: true)
      }
    }
    newObserver.setDelegate(delegate, queue: .main)
    observer = newObserver
    observerDelegate = delegate

    if newObserver.calls.contains(where: { $0.isOutgoing && !$0.hasEnded }) {
      finish(observed: true)
      return
    }

    let limit = max(1.0, min(maxSeconds, 120.0))
    timer = Timer.scheduledTimer(withTimeInterval: limit, repeats: false) { [weak self] _ in
      self?.finish(observed: false)
    }
  }

  private func finish(observed: Bool) {
    timer?.invalidate()
    timer = nil
    observer?.setDelegate(nil, queue: nil)
    observer = nil
    observerDelegate = nil
    if backgroundTask != .invalid {
      UIApplication.shared.endBackgroundTask(backgroundTask)
      backgroundTask = .invalid
    }
    if let promise = pending {
      pending = nil
      promise.resolve(["observed": observed])
    }
  }
}

private final class OutgoingCallDelegate: NSObject, CXCallObserverDelegate {
  private let onChange: (CXCall) -> Void

  init(onChange: @escaping (CXCall) -> Void) {
    self.onChange = onChange
  }

  func callObserver(_ callObserver: CXCallObserver, callChanged call: CXCall) {
    onChange(call)
  }
}
