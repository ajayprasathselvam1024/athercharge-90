import SwiftUI

public struct BatteryRingView: View {
    public let percentage: Int
    public let targetPercent: Int
    public let isCharging: Bool
    public let isStale: Bool

    @State private var pulse = false

    public init(percentage: Int, targetPercent: Int, isCharging: Bool, isStale: Bool) {
        self.percentage = percentage
        self.targetPercent = targetPercent
        self.isCharging = isCharging
        self.isStale = isStale
    }

    private var clampedProgress: Double {
        min(max(Double(percentage) / 100.0, 0.0), 1.0)
    }

    private var targetProgress: Double {
        min(max(Double(targetPercent) / 100.0, 0.0), 1.0)
    }

    private var ringColor: Color {
        if isStale { return .orange }
        if isCharging { return Color("AccentColor") }
        if percentage <= 20 { return .red }
        return .green
    }

    public var body: some View {
        ZStack {
            Circle()
                .stroke(Color.primary.opacity(0.08), lineWidth: 22)

            if isCharging && !isStale {
                Circle()
                    .stroke(ringColor.opacity(pulse ? 0.28 : 0.08), lineWidth: 30)
                    .scaleEffect(pulse ? 1.03 : 0.98)
                    .animation(.easeInOut(duration: 1.4).repeatForever(autoreverses: true), value: pulse)
            }

            Circle()
                .trim(from: 0, to: clampedProgress)
                .stroke(
                    AngularGradient(
                        gradient: Gradient(colors: [ringColor.opacity(0.7), ringColor]),
                        center: .center
                    ),
                    style: StrokeStyle(lineWidth: 22, lineCap: .round)
                )
                .rotationEffect(.degrees(-90))
                .animation(.spring(response: 0.7, dampingFraction: 0.8), value: clampedProgress)

            // Target threshold notch on the ring
            GeometryReader { geo in
                let size = min(geo.size.width, geo.size.height)
                let radius = size / 2
                let angle = (targetProgress * 360.0 - 90.0) * .pi / 180.0
                let x = radius + cos(angle) * radius
                let y = radius + sin(angle) * radius

                Circle()
                    .fill(Color.primary)
                    .frame(width: 10, height: 10)
                    .overlay(Circle().stroke(Color(.systemBackground), lineWidth: 2))
                    .position(x: x, y: y)
            }

            VStack(spacing: 6) {
                if isCharging {
                    Image(systemName: "bolt.fill")
                        .font(.title2.weight(.bold))
                        .foregroundStyle(isStale ? .orange : .yellow)
                        .symbolEffect(.pulse, isActive: isCharging && !isStale)
                } else {
                    Image(systemName: "battery.100")
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(.secondary)
                }

                Text("\(percentage)%")
                    .font(.system(size: 52, weight: .bold, design: .rounded))
                    .contentTransition(.numericText())

                Text("Target \(targetPercent)%")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.secondary)
            }
        }
        .frame(width: 230, height: 230)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Battery \(percentage) percent, target \(targetPercent) percent, \(isCharging ? "charging" : "not charging")")
        .onAppear { pulse = true }
    }
}
