Pod::Spec.new do |s|
  s.name = 'AudioReglages'
  s.version = '1.0.0'
  s.summary = 'TAMBOUR MIXER : tampon AVAudioSession et fréquence'
  s.license = 'GPL-3.0'
  s.homepage = 'https://example.invalid/tambour-mixer'
  s.author = 'TAMBOUR'
  s.source = { :git => 'https://github.com/y2f6wttndr-lab/tambour-ios.git', :tag => s.version.to_s }
  s.source_files = 'ios/Sources/**/*.{swift,h,m}'
  s.ios.deployment_target = '15.0'
  s.dependency 'Capacitor'
  s.frameworks = 'AVFoundation'
  s.swift_version = '5.9'
end
