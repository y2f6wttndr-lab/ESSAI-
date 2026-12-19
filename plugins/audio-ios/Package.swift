// swift-tools-version: 5.9
// Réglages audio iOS de TAMBOUR MIXER (Capacitor 8, Swift Package Manager).
// Le nom du paquet et le nom du produit DOIVENT être « AudioIos » : Capacitor fabrique
// ce nom à partir du nom npm (« audio-ios » → fixName → AudioIos) et l'écrit dans
// ios/App/CapApp-SPM/Package.swift. Avec un autre nom, xcodebuild ne trouve pas le produit.
import PackageDescription

let package = Package(
    name: "AudioIos",
    platforms: [.iOS(.v15)],
    products: [
        .library(name: "AudioIos", targets: ["AudioReglagesPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "AudioReglagesPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/AudioReglagesPlugin",
            linkerSettings: [.linkedFramework("AVFoundation")]
        )
    ]
)
