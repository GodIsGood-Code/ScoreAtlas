// swift-tools-version: 5.9
import PackageDescription

// ScoreAtlas's note listening on the iPad (Transkun 2.0 on Core ML). Wired into the app by `npx cap sync ios`
// (native/package.json lists this folder), so the Xcode project itself never changes.
let package = Package(
    name: "ScoreatlasTranskun",
    platforms: [.iOS(.v15)],
    products: [
        .library(name: "ScoreatlasTranskun", targets: ["TranskunPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "TranskunPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "Sources/TranskunPlugin",
            resources: [
                .copy("Resources/transkun.mlpackage"),
                .copy("Resources/transkun-front.bin"),
                .copy("Resources/LICENSE-transkun.txt")
            ]
        )
    ]
)
