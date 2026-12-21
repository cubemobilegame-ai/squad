# Dodaje do projektu iOS rozszerzenie widżetu (SquadWidget) i osadza je w aplikacji.
require 'xcodeproj'
require 'fileutils'
repo, build = ARGV[0], ARGV[1]
team = ENV['TEAM_ID']; bid = ENV['BUNDLE_ID']
a = File.join(build, 'ios', 'App')
dir = File.join(a, 'SquadWidget'); FileUtils.mkdir_p(dir)
%w[SquadWidget.swift SquadLive.swift Info.plist SquadWidget.entitlements].each { |f| FileUtils.cp(File.join(repo, 'ios', 'widget', f), File.join(dir, f)) }

proj = Xcodeproj::Project.open(File.join(a, 'App.xcodeproj'))
app = proj.targets.find { |t| t.name == 'App' } or abort 'brak targetu App'
wt = proj.new_target(:app_extension, 'SquadWidget', :ios, '16.2')
grp = proj.main_group.new_group('SquadWidget', 'SquadWidget')
src = grp.new_file('SquadWidget.swift')
src2 = grp.new_file('SquadLive.swift')
grp.new_file('Info.plist'); grp.new_file('SquadWidget.entitlements')
wt.add_file_references([src, src2])
wt.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = "#{bid}.widget"
  s['PRODUCT_NAME'] = '$(TARGET_NAME)'
  s['INFOPLIST_FILE'] = 'SquadWidget/Info.plist'
  s['CODE_SIGN_ENTITLEMENTS'] = 'SquadWidget/SquadWidget.entitlements'
  s['SWIFT_VERSION'] = '5.0'
  s['IPHONEOS_DEPLOYMENT_TARGET'] = '16.2'
  s['TARGETED_DEVICE_FAMILY'] = '1'
  s['MARKETING_VERSION'] = '1.0.0'
  s['CURRENT_PROJECT_VERSION'] = '1'
  s['SKIP_INSTALL'] = 'YES'
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['CODE_SIGN_STYLE'] = 'Automatic'
  s['DEVELOPMENT_TEAM'] = team if team
  s['LD_RUNPATH_SEARCH_PATHS'] = '$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks'
  s['SWIFT_EMIT_LOC_STRINGS'] = 'YES'
end
embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.symbol_dst_subfolder_spec = :plug_ins
bf = embed.add_file_reference(wt.product_reference, true)
bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
app.add_dependency(wt)
# Pliki tłumaczeń (InfoPlist.strings) dla 16 języków - dzięki nim App Store pokazuje wszystkie języki aplikacji
langs = %w[en pl es de fr it cs uk pt ru hu ar ja hi id tr]
agrp = proj.main_group['App'] || proj.main_group.new_group('App', 'App')
vg = agrp.new_variant_group('InfoPlist.strings')
langs.each do |l|
  d = File.join(a, 'App', "#{l}.lproj"); FileUtils.mkdir_p(d)
  File.write(File.join(d, 'InfoPlist.strings'), "\"CFBundleDisplayName\" = \"Squad\";\n")
  r = vg.new_reference("#{l}.lproj/InfoPlist.strings")
  r.name = l
  r.last_known_file_type = 'text.plist.strings'
end
app.resources_build_phase.add_file_reference(vg, true)
proj.root_object.known_regions = (proj.root_object.known_regions.to_a + langs + ['Base']).uniq
proj.save
puts 'widget target OK'
