import { getRole, getToken } from "@/src/utils/auth";
import { getItem } from "@/src/utils/storage";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Image, Text, View } from "react-native";

export default function SplashScreen() {
useEffect(() => {
  let mounted = true;

  const init = async () => {
    try {
      const token = await getToken();
      const role = await getRole();
      const onboarded = await getItem("onboardingCompleted");

      setTimeout(() => {
        if (!mounted) return;

        if (token) {
          if (role === "driver" || role === "agent") {
            router.replace("/driver");
          } else if (role === "super_admin") {
            router.replace("/admin");
          } else {
            router.replace("/home");
          }
          return;
        }

        if (onboarded === "true") {
          router.replace("/login");
          return;
        }

        router.replace("/onboarding");
      }, 1500);
    } catch {
      router.replace("/onboarding");
    }
  };

  init();

  return () => {
    mounted = false;
  };
}, []);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#D32F2F",
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 24,
      }}
    >
      <StatusBar style="light" />

      {/* Decorative top circle */}
      <View
        style={{
          position: "absolute",
          top: -100,
          right: -100,
          width: 250,
          height: 250,
          borderRadius: 125,
          backgroundColor: "#FFFFFF",
          opacity: 0.08,
        }}
      />

      {/* Decorative bottom circle */}
      <View
        style={{
          position: "absolute",
          bottom: -80,
          left: -80,
          width: 200,
          height: 200,
          borderRadius: 100,
          backgroundColor: "#FFFFFF",
          opacity: 0.06,
        }}
      />

      {/* Logo Container with enhanced styling */}
      <View
        style={{
          backgroundColor: "#FFFFFF",
          width: 160,
          height: 160,
          borderRadius: 80,
          justifyContent: "center",
          alignItems: "center",
          marginBottom: 40,
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 12 },
          shadowOpacity: 0.25,
          shadowRadius: 32,
          elevation: 24,
        }}
      >
        <Image
          source={require("../assets/logo.png")}
          style={{ width: 90, height: 90, resizeMode: "contain" }}
        />
      </View>

      {/* App Name */}
      <Text
        style={{
          fontSize: 48,
          fontWeight: "800",
          color: "#FFFFFF",
          letterSpacing: 2,
          marginBottom: 12,
        }}
      >
        SkipQ
      </Text>

      {/* Accent line */}
      <View
        style={{
          width: 70,
          height: 5,
          backgroundColor: "#FFFFFF",
          borderRadius: 2.5,
          marginBottom: 20,
          opacity: 0.9,
        }}
      />

      {/* Tagline */}
      <Text
        style={{
          fontSize: 16,
          color: "rgba(255, 255, 255, 0.85)",
          textAlign: "center",
          lineHeight: 24,
          fontWeight: "400",
          letterSpacing: 0.5,
        }}
      >
        Skip the queue, ride smarter.
      </Text>
    </View>
  );
}
