import { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
} from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { approveRegistration, getBusState, type BusState } from "@/src/utils/bus";

export default function SuperAdminScreen() {
  const [state, setState] = useState<BusState | null>(null);
  const [loading, setLoading] = useState(false);

  const loadState = async () => {
    const data = await getBusState();
    setState(data);
  };

  useEffect(() => {
    loadState();
  }, []);

  const handleApprove = async (id: string) => {
    setLoading(true);
    const updated = await approveRegistration(id);
    setState(updated);
    setLoading(false);
  };

  if (Platform.OS !== "web") {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
        <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 12 }}>
          Super admin approval is available on the web only.
        </Text>
        <Text style={{ color: "#666666", textAlign: "center" }}>
          Use the SkipQ web dashboard to approve new drivers and vehicles.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#FAFAFA" }}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      <View
        style={{
          backgroundColor: "#D32F2F",
          paddingTop: 70,
          paddingBottom: 40,
          paddingHorizontal: 24,
          borderBottomLeftRadius: 40,
          borderBottomRightRadius: 40,
        }}
      >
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

        <Text
          style={{
            color: "#FFFFFF",
            fontSize: 32,
            fontWeight: "800",
            marginBottom: 8,
          }}
        >
          Super Admin
        </Text>
        <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 14 }}>
          Approve new vehicles and driver registrations.
        </Text>
      </View>

      <View style={{ paddingHorizontal: 24, paddingTop: 24 }}>
        <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 16 }}>
          Pending approvals
        </Text>

        {state?.pendingRegistrations.length ? (
          state.pendingRegistrations.map((item) => (
            <View
              key={item.id}
              style={{
                backgroundColor: "#FFFFFF",
                borderRadius: 20,
                padding: 20,
                marginBottom: 16,
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.08,
                shadowRadius: 15,
                elevation: 5,
              }}
            >
              <Text style={{ fontSize: 16, fontWeight: "700", marginBottom: 6 }}>
                {item.title}
              </Text>
              <Text style={{ color: "#666666", marginBottom: 14 }}>
                {item.subtitle}
              </Text>
              <TouchableOpacity
                onPress={() => handleApprove(item.id)}
                disabled={loading}
                style={{
                  backgroundColor: "#D32F2F",
                  borderRadius: 14,
                  paddingVertical: 14,
                  alignItems: "center",
                }}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
                    Approve request
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          ))
        ) : (
          <Text style={{ color: "#999999" }}>
            No pending registrations at the moment.
          </Text>
        )}
      </View>
    </ScrollView>
  );
}
