plugins {
    id("com.android.application")
}

android {
    namespace = "app.bluedeck"
    compileSdk = 37

    defaultConfig {
        applicationId = "app.bluedeck"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1.0"
    }

    // The key that signs what goes to the store stays outside of this public
    // project. Without it everything else can still be built and tried.
    val keyFile = providers.environmentVariable("BLUEDECK_KEY_FILE").orNull
    signingConfigs {
        if (keyFile != null) {
            create("store") {
                storeFile = file(keyFile)
                storePassword = providers.environmentVariable("BLUEDECK_KEY_PASSWORD").get()
                keyAlias = "bluedeck"
                keyPassword = storePassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("store")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        warningsAsErrors = true
        // A newer version of something is no fault of this one.
        disable += setOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion")
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
}
