import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import com.google.protobuf.gradle.id

plugins {
    id("com.android.application")
    id("com.google.protobuf")
}

// numéro de version passé par le workflow : -PvCode=88 -PvName=3.67
val vCode = (findProperty("vCode") as String?)?.toInt() ?: 1
val vName = (findProperty("vName") as String?) ?: "dev"
// aperçu (-Ppreview=true) : autre identifiant et autre nom, s'installe à côté de MyCertif sans la remplacer
val preview = (findProperty("preview") as String?) == "true"

android {
    namespace = "com.hamzabenazouz.splunk"
    compileSdk = 36

    defaultConfig {
        applicationId = if (preview) "com.hamzabenazouz.splunk.preview" else "com.hamzabenazouz.splunk"
        manifestPlaceholders["appLabel"] = if (preview) "MyCertif Aperçu" else "@string/app_name"
        minSdk = 26
        targetSdk = 33
        versionCode = vCode
        versionName = vName
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = false          // pas de R8 : NewPipeExtractor / Rhino utilisent la réflexion
            isShrinkResources = false
            // APK non signé : la signature (clé de MyCertif) est faite hors du dépôt
        }
    }

    compileOptions {
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        resources.excludes += setOf("META-INF/DEPENDENCIES", "META-INF/LICENSE*", "META-INF/NOTICE*", "META-INF/*.kotlin_module", "META-INF/versions/9/OSGI-INF/MANIFEST.MF")
    }

    lint { abortOnError = false; checkReleaseBuilds = false }
}

kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_17) }
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs_nio:2.1.5")

    implementation("androidx.core:core-ktx:1.18.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.11.0")
    implementation("com.squareup.okhttp3:okhttp:5.3.2")

    // lecteur (mêmes versions que LibreTube)
    implementation("androidx.media3:media3-exoplayer:1.9.2")
    implementation("androidx.media3:media3-exoplayer-hls:1.9.2")
    implementation("androidx.media3:media3-exoplayer-dash:1.9.2")
    implementation("androidx.media3:media3-ui:1.9.2")
    implementation("com.github.libre-tube:NewPipeExtractor:894ae97")
    implementation("com.google.protobuf:protobuf-javalite:4.33.5")
    implementation("com.google.protobuf:protobuf-kotlin-lite:4.33.5")
}

protobuf {
    protoc { artifact = "com.google.protobuf:protoc:4.33.5" }
    generateProtoTasks {
        all().forEach { task ->
            task.plugins { id("java") { option("lite") } }   // comme LibreTube
        }
    }
}
