import { API_URL } from "@/src/config/api";
import { type UserRole, isLoggedIn, signIn } from "@/src/utils/auth";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

export default function OTPScreen() {
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);

  const { phone, role } = useLocalSearchParams<{ phone?: string; role?: string }>();
  const selectedRole = (role as UserRole | undefined) ?? "passenger";

  useEffect(() => {
    const validate = async () => {
      if (await isLoggedIn()) {
        router.replace("/home");
        return;
      }

      if (!phone) {
        router.replace("/login");
      }
    };

    validate();
  }, [phone]);

  const handleVerify = async () => {
    const cleanOtp = otp.trim();

    if (!cleanOtp || cleanOtp.length < 4) return;

    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/auth/verify-otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone,
          code: cleanOtp,
          role: selectedRole,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        const userRole = (data.user?.role as UserRole | undefined) ?? selectedRole;
        await signIn(data.token, typeof phone === "string" ? phone : undefined, userRole);

        setLoading(false);

        if (userRole === "driver" || userRole === "agent") {
          router.replace("/driver");
        } else if (userRole === "super_admin") {
          router.replace("/admin");
        } else {
          router.replace("/home");
        }
      } else {
        setLoading(false);
        console.log(data.message);
      }
    } catch (error) {
      setLoading(false);
      console.log("OTP verify error:", error);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: "#FAFAFA" }}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="always"
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
      >
          <View style={{ flex: 1, backgroundColor: "#FAFAFA" }}>
            {/* TOP SECTION */}
            <View
              style={{
                backgroundColor: "#D32F2F",
                height: 280,
                borderBottomLeftRadius: 40,
                borderBottomRightRadius: 40,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <TouchableOpacity
                onPress={() => router.back()}
                style={{
                  position: "absolute",
                  top: 60,
                  left: 24,
                }}
              >
                <Ionicons name="arrow-back" size={24} color="#fff" />
              </TouchableOpacity>

              <Ionicons name="shield-checkmark-outline" size={60} color="#fff" />

              <Text
                style={{
                  fontSize: 28,
                  fontWeight: "800",
                  color: "#fff",
                  marginTop: 20,
                }}
              >
                Verify OTP
              </Text>
            </View>

            {/* FORM */}
            <View style={{ padding: 24, marginTop: 30 }}>
              <Text style={{ textAlign: "center", marginBottom: 20 }}>
                Enter code sent to {phone}
              </Text>

              <TextInput
                placeholder="0000"
                keyboardType="number-pad"
                value={otp}
                onChangeText={(value) => setOtp(value.replace(/[^0-9]/g, ""))}
                maxLength={4}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                inputMode="numeric"
                onSubmitEditing={handleVerify}
                style={{
                  borderWidth: 1,
                  borderColor: "#ddd",
                  borderRadius: 10,
                  padding: 15,
                  fontSize: 20,
                  textAlign: "center",
                  backgroundColor: "#fff",
                }}
              />

              <TouchableOpacity
                onPress={handleVerify}
                disabled={loading}
                style={{
                  backgroundColor: "#D32F2F",
                  padding: 16,
                  borderRadius: 12,
                  marginTop: 20,
                  alignItems: "center",
                  opacity: loading ? 0.7 : 1,
                }}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={{ color: "#fff", fontWeight: "700" }}>
                    Verify
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
    </KeyboardAvoidingView>
  );
}
