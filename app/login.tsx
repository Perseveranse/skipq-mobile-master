import { API_URL } from "@/src/config/api";
import { type UserRole, getRole, isLoggedIn } from "@/src/utils/auth";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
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

export default function LoginScreen() {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole>("passenger");

  useEffect(() => {
    const checkAuth = async () => {
      if (await isLoggedIn()) {
        const role = await getRole();
        if (role === "driver" || role === "agent") {
          router.replace("/driver");
        } else if (role === "super_admin") {
          router.replace("/admin");
        } else {
          router.replace("/home");
        }
      }
    };

    checkAuth();
  }, []);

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
          <View
            style={{
              flex: 1,
              backgroundColor: "#FAFAFA",
            }}
          >
            {/* Decorative top section */}
            <View
              style={{
                backgroundColor: "#D32F2F",
                height: 280,
                borderBottomLeftRadius: 40,
                borderBottomRightRadius: 40,
                justifyContent: "center",
                alignItems: "center",
                paddingTop: 40,
              }}
            >
              <View
                style={{
                  position: "absolute",
                  top: -50,
                  right: -50,
                  width: 180,
                  height: 180,
                  borderRadius: 90,
                  backgroundColor: "#FFFFFF",
                  opacity: 0.08,
                }}
              />

              <View
                style={{
                  width: 100,
                  height: 100,
                  borderRadius: 50,
                  backgroundColor: "#FFFFFF",
                  justifyContent: "center",
                  alignItems: "center",
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 8 },
                  shadowOpacity: 0.15,
                  shadowRadius: 20,
                  elevation: 10,
                }}
              >
                <Ionicons
                  name="person-outline"
                  size={48}
                  color="#D32F2F"
                />
              </View>

              <Text
                style={{
                  fontSize: 28,
                  fontWeight: "800",
                  color: "#FFFFFF",
                  marginTop: 20,
                  letterSpacing: 0.5,
                }}
              >
                Welcome Back
              </Text>
            </View>

            {/* Form Section */}
            <View
              style={{
                flex: 1,
                paddingHorizontal: 24,
                paddingTop: 40,
              }}
            >
              <Text
                style={{
                  fontSize: 15,
                  color: "#666666",
                  lineHeight: 24,
                  marginBottom: 32,
                  textAlign: "center",
                }}
              >
                Enter your phone number to continue using SkipQ.
              </Text>

              {/* Phone Input */}
              <View
                style={{
                  backgroundColor: "#FFFFFF",
                  borderRadius: 20,
                  padding: 24,
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.06,
                  shadowRadius: 12,
                  elevation: 4,
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "600",
                    color: "#999999",
                    marginBottom: 10,
                    textTransform: "uppercase",
                    letterSpacing: 1,
                  }}
                >
                  Phone Number
                </Text>

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    borderWidth: 2,
                    borderColor: "#F0F0F0",
                    borderRadius: 14,
                    paddingHorizontal: 16,
                    backgroundColor: "#FAFAFA",
                  }}
                >
                  <Ionicons
                    name="call-outline"
                    size={20}
                    color="#D32F2F"
                  />

                  <TextInput
                    placeholder="0551234567"
                    placeholderTextColor="#BBBBBB"
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={(value) => setPhone(value.replace(/[^0-9+]/g, ""))}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoFocus={Platform.OS === "web"}
                    returnKeyType="done"
                    inputMode="tel"
                    style={{
                      flex: 1,
                      paddingVertical: 18,
                      paddingHorizontal: 12,
                      fontSize: 16,
                      color: "#1A1A1A",
                    }}
                  />
                </View>
              </View>

              <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
                {[
                  { key: "passenger", label: "Passenger" },
                  { key: "driver", label: "Driver" },
                  { key: "super_admin", label: "Admin" },
                ].map((option) => {
                  const active = selectedRole === option.key;
                  return (
                    <TouchableOpacity
                      key={option.key}
                      onPress={() => setSelectedRole(option.key as UserRole)}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        borderRadius: 999,
                        alignItems: "center",
                        backgroundColor: active ? "#D32F2F" : "#F5F5F5",
                      }}
                    >
                      <Text style={{ color: active ? "#FFFFFF" : "#666666", fontWeight: "700" }}>
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Continue Button */}
              <TouchableOpacity
                disabled={loading}
                onPress={async () => {
                  if (!phone || phone.length < 9) return;

                  setLoading(true);

                  try {
                    const res = await fetch(
                      `${API_URL}/auth/send-otp`,
                      {
                        method: "POST",
                        headers: {
                          "Content-Type": "application/json",
                        },
                        body: JSON.stringify({ phone, role: selectedRole }),
                      }
                    );

                    const data = await res.json();

                    if (res.ok) {
                      setLoading(false);

                      router.push({
                        pathname: "/otp",
                        params: { phone, role: selectedRole },
                      });
                    } else {
                      setLoading(false);
                      console.log(data.message);
                    }
                  } catch (err) {
                    setLoading(false);
                    console.log("Network error", err);
                  }
                }}
                style={{
                  backgroundColor: "#D32F2F",
                  paddingVertical: 18,
                  borderRadius: 16,
                  alignItems: "center",
                  marginTop: 28,
                  shadowColor: "#D32F2F",
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: 0.35,
                  shadowRadius: 12,
                  elevation: 8,
                  flexDirection: "row",
                  justifyContent: "center",
                  opacity: loading ? 0.7 : 1,
                }}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Text
                      style={{
                        color: "#FFFFFF",
                        fontSize: 18,
                        fontWeight: "700",
                        letterSpacing: 0.5,
                      }}
                    >
                      Continue
                    </Text>

                    <Ionicons
                      name="arrow-forward"
                      size={20}
                      color="#FFFFFF"
                      style={{ marginLeft: 8 }}
                    />
                  </>
                )}
              </TouchableOpacity>

              {/* Bottom Text */}
              <Text
                style={{
                  textAlign: "center",
                  marginTop: 28,
                  color: "#999999",
                  lineHeight: 22,
                  fontSize: 13,
                }}
              >
                By continuing, you agree to SkipQ's{" "}
                <Text
                  style={{
                    color: "#D32F2F",
                    fontWeight: "600",
                  }}
                >
                  terms and conditions
                </Text>
                .
              </Text>
            </View>
          </View>
        </ScrollView>
    </KeyboardAvoidingView>
  );
}
