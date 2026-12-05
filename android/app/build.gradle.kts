plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "net.calibrvpn.client"
    compileSdk = 35
    defaultConfig {
        applicationId = "net.calibrvpn.client"
        minSdk = 26
        targetSdk = 35
        versionCode = 36
        versionName = "0.3.6"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.core:core-ktx:1.15.0")
}
