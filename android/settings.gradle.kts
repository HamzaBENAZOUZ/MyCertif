// Appli Android MyCertif (coquille WebView + lecteur LibreTube intégré). Construite par .github/workflows/android-build.yml.
pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        maven(url = "https://jitpack.io")   // NewPipeExtractor (version de LibreTube)
    }
}
rootProject.name = "MyCertif"
include(":app")
