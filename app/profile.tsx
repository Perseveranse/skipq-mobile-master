import { appTheme, cardStyle } from "@/src/ui/theme";
import { getToken, signOut } from "@/src/utils/auth";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import {
    Alert,
    ScrollView,
    Switch,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

export default function ProfileScreen() {
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [darkModeEnabled, setDarkModeEnabled] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      {
        text: "Cancel",
        onPress: () => {},
        style: "cancel",
      },
      {
        text: "Logout",
        onPress: async () => {
          setIsSigningOut(true);

          try {
            await signOut();

            // Debug: check token immediately after signOut
            try {
              const t = await getToken();
              // eslint-disable-next-line no-console
              console.debug("profile.handleLogout: token after signOut ->", t);
            } catch (err) {
              // eslint-disable-next-line no-console
              console.warn("profile.handleLogout: error checking token", err);
            }

            await router.replace("/login");
          } catch {
            router.replace("/login");
          } finally {
            setIsSigningOut(false);
          }
        },
        style: "destructive",
      },
    ]);
  };

  return (
    <ScrollView
      style={{
        flex: 1,
        backgroundColor: appTheme.background,
      }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View
        style={{
          backgroundColor: appTheme.primary,
          paddingTop: 60,
          paddingBottom: 40,
          paddingHorizontal: 24,
          borderBottomLeftRadius: 40,
          borderBottomRightRadius: 40,
        }}
      >
        {/* Back Button */}
        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: "rgba(255, 255, 255, 0.2)",
            justifyContent: "center",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>

        {/* Profile Info */}
        <View
          style={{
            alignItems: "center",
          }}
        >
          {/* Avatar */}
          <View
            style={{
              width: 100,
              height: 100,
              borderRadius: 50,
              backgroundColor: appTheme.surface,
              justifyContent: "center",
              alignItems: "center",
              marginBottom: 16,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.15,
              shadowRadius: 20,
              elevation: 10,
            }}
          >
            <Ionicons name="person" size={50} color={appTheme.primary} />
          </View>

          {/* Name */}
          <Text
            style={{
              fontSize: 24,
              fontWeight: "800",
              color: "#FFFFFF",
              marginBottom: 4,
            }}
          >
            John Doe
          </Text>

          {/* Phone */}
          <Text
            style={{
              fontSize: 14,
              color: "rgba(255, 255, 255, 0.8)",
              marginBottom: 12,
            }}
          >
            +233 5512 34567
          </Text>

          {/* Edit Profile Button */}
          <TouchableOpacity
            style={{
              backgroundColor: "rgba(255, 255, 255, 0.2)",
              paddingHorizontal: 24,
              paddingVertical: 10,
              borderRadius: 20,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <Ionicons name="create-outline" size={16} color="#FFFFFF" />
            <Text
              style={{
                color: "#FFFFFF",
                fontWeight: "600",
                marginLeft: 6,
                fontSize: 13,
              }}
            >
              Edit Profile
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ paddingHorizontal: 24, marginTop: 24 }}>
        <View style={{ ...cardStyle(), marginBottom: 20 }}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: appTheme.primary, textTransform: "uppercase" }}>Quick access</Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 20, fontWeight: "800", color: appTheme.text }}>4</Text>
              <Text style={{ color: appTheme.muted, marginTop: 4 }}>Trips booked</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 20, fontWeight: "800", color: appTheme.success }}>Paid</Text>
              <Text style={{ color: appTheme.muted, marginTop: 4 }}>Latest status</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Account Section */}
      <View style={{ paddingHorizontal: 24, marginTop: 8 }}>
        <Text
          style={{
            fontSize: 14,
            fontWeight: "700",
            color: "#999999",
            marginBottom: 16,
            textTransform: "uppercase",
            letterSpacing: 1,
          }}
        >
          Account
        </Text>

        {/* Card Container */}
        <View
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 20,
            overflow: "hidden",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.06,
            shadowRadius: 12,
            elevation: 4,
          }}
        >
          {/* Wallet */}
          <TouchableOpacity
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 18,
              borderBottomWidth: 1,
              borderBottomColor: "#F0F0F0",
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "rgba(211, 47, 47, 0.1)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 16,
              }}
            >
              <MaterialCommunityIcons
                name="wallet-outline"
                size={22}
                color="#D32F2F"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#1A1A1A",
                }}
              >
                Wallet
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: "#999999",
                  marginTop: 4,
                }}
              >
                GHS 250.50
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#CCCCCC" />
          </TouchableOpacity>

          {/* Booking History */}
          <TouchableOpacity
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 18,
              borderBottomWidth: 1,
              borderBottomColor: "#F0F0F0",
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "rgba(211, 47, 47, 0.1)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 16,
              }}
            >
              <MaterialCommunityIcons
                name="history"
                size={22}
                color="#D32F2F"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#1A1A1A",
                }}
              >
                Booking History
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: "#999999",
                  marginTop: 4,
                }}
              >
                View past bookings
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#CCCCCC" />
          </TouchableOpacity>

          {/* Saved Locations */}
          <TouchableOpacity
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 18,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "rgba(211, 47, 47, 0.1)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 16,
              }}
            >
              <Ionicons
                name="location-outline"
                size={22}
                color="#D32F2F"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#1A1A1A",
                }}
              >
                Saved Locations
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: "#999999",
                  marginTop: 4,
                }}
              >
                3 saved locations
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#CCCCCC" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Settings Section */}
      <View style={{ paddingHorizontal: 24, marginTop: 32 }}>
        <Text
          style={{
            fontSize: 14,
            fontWeight: "700",
            color: "#999999",
            marginBottom: 16,
            textTransform: "uppercase",
            letterSpacing: 1,
          }}
        >
          Settings
        </Text>

        {/* Settings Card Container */}
        <View
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 20,
            overflow: "hidden",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.06,
            shadowRadius: 12,
            elevation: 4,
          }}
        >
          {/* Notifications */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 18,
              borderBottomWidth: 1,
              borderBottomColor: "#F0F0F0",
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "rgba(211, 47, 47, 0.1)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 16,
              }}
            >
              <Ionicons
                name="notifications-outline"
                size={22}
                color="#D32F2F"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#1A1A1A",
                }}
              >
                Notifications
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: "#999999",
                  marginTop: 4,
                }}
              >
                Queue and booking alerts
              </Text>
            </View>
            <Switch
              value={notificationsEnabled}
              onValueChange={setNotificationsEnabled}
              trackColor={{ false: "#E8E8E8", true: "rgba(211, 47, 47, 0.3)" }}
              thumbColor={notificationsEnabled ? "#D32F2F" : "#CCCCCC"}
            />
          </View>

          {/* Dark Mode */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 18,
              borderBottomWidth: 1,
              borderBottomColor: "#F0F0F0",
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "rgba(211, 47, 47, 0.1)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 16,
              }}
            >
              <Ionicons name="moon-outline" size={22} color="#D32F2F" />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#1A1A1A",
                }}
              >
                Dark Mode
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: "#999999",
                  marginTop: 4,
                }}
              >
                Easy on the eyes
              </Text>
            </View>
            <Switch
              value={darkModeEnabled}
              onValueChange={setDarkModeEnabled}
              trackColor={{ false: "#E8E8E8", true: "rgba(211, 47, 47, 0.3)" }}
              thumbColor={darkModeEnabled ? "#D32F2F" : "#CCCCCC"}
            />
          </View>

          {/* Biometric Security */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 18,
              borderBottomWidth: 1,
              borderBottomColor: "#F0F0F0",
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "rgba(211, 47, 47, 0.1)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 16,
              }}
            >
              <MaterialCommunityIcons
                name="fingerprint"
                size={22}
                color="#D32F2F"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#1A1A1A",
                }}
              >
                Biometric Security
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: "#999999",
                  marginTop: 4,
                }}
              >
                Fingerprint or Face ID
              </Text>
            </View>
            <Switch
              value={biometricEnabled}
              onValueChange={setBiometricEnabled}
              trackColor={{ false: "#E8E8E8", true: "rgba(211, 47, 47, 0.3)" }}
              thumbColor={biometricEnabled ? "#D32F2F" : "#CCCCCC"}
            />
          </View>

          {/* Help & Support */}
          <TouchableOpacity
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 18,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "rgba(211, 47, 47, 0.1)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 16,
              }}
            >
              <Ionicons name="help-circle-outline" size={22} color="#D32F2F" />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#1A1A1A",
                }}
              >
                Help & Support
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: "#999999",
                  marginTop: 4,
                }}
              >
                Contact support team
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#CCCCCC" />
          </TouchableOpacity>
        </View>
      </View>

      {/* More Section */}
      <View style={{ paddingHorizontal: 24, marginTop: 32 }}>
        <Text
          style={{
            fontSize: 14,
            fontWeight: "700",
            color: "#999999",
            marginBottom: 16,
            textTransform: "uppercase",
            letterSpacing: 1,
          }}
        >
          More
        </Text>

        {/* More Card Container */}
        <View
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 20,
            overflow: "hidden",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.06,
            shadowRadius: 12,
            elevation: 4,
          }}
        >
          {/* About */}
          <TouchableOpacity
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 18,
              borderBottomWidth: 1,
              borderBottomColor: "#F0F0F0",
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "rgba(211, 47, 47, 0.1)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 16,
              }}
            >
              <Ionicons name="information-circle-outline" size={22} color="#D32F2F" />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#1A1A1A",
                }}
              >
                About SkipQ
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: "#999999",
                  marginTop: 4,
                }}
              >
                Version 1.0.0
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#CCCCCC" />
          </TouchableOpacity>

          {/* Terms & Privacy */}
          <TouchableOpacity
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 20,
              paddingVertical: 18,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "rgba(211, 47, 47, 0.1)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 16,
              }}
            >
              <MaterialCommunityIcons
                name="file-document-outline"
                size={22}
                color="#D32F2F"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#1A1A1A",
                }}
              >
                Terms & Privacy
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: "#999999",
                  marginTop: 4,
                }}
              >
                Read our policies
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#CCCCCC" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Logout Button */}
      <TouchableOpacity
        onPress={handleLogout}
        disabled={isSigningOut}
        style={{
          marginHorizontal: 24,
          marginTop: 32,
          marginBottom: 40,
          backgroundColor: "#D32F2F",
          paddingVertical: 18,
          borderRadius: 16,
          alignItems: "center",
          flexDirection: "row",
          justifyContent: "center",
          shadowColor: "#D32F2F",
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.35,
          shadowRadius: 12,
          elevation: 8,
          opacity: isSigningOut ? 0.7 : 1,
        }}
      >
        <Ionicons name="log-out-outline" size={20} color="#FFFFFF" />
        <Text
          style={{
            color: "#FFFFFF",
            fontSize: 18,
            fontWeight: "700",
            letterSpacing: 0.5,
            marginLeft: 8,
          }}
        >
          {isSigningOut ? "Signing out..." : "Logout"}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
