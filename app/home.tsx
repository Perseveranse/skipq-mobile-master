import { appTheme, cardStyle } from "@/src/ui/theme";
import { isLoggedIn } from "@/src/utils/auth";
import { bookSeat, getBusState, type BusState } from "@/src/utils/bus";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
    Modal,
    Platform,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

export default function HomeScreen() {
  const [busState, setBusState] = useState<BusState | null>(null);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);

  const fare = 70;

  const activeBus = busState?.activeBus ?? {
    id: 1,
    name: "VIP Sprinter",
    driver: "Kwame Asante",
    seatsLeft: 4,
    totalSeats: 18,
  };

  const queuedBuses = busState?.queuedBuses ?? [
    { id: 2, name: "VIP Sprinter 2" },
    { id: 3, name: "VIP Sprinter 3" },
  ];

  const statusLabel = activeBus.seatsLeft > 0 ? "Seats still available" : "Sold out";
  const seatsFilled = activeBus.totalSeats - activeBus.seatsLeft;

  const progress = (seatsFilled / activeBus.totalSeats) * 100;

  useEffect(() => {
    const checkAuth = async () => {
      const loggedIn = await isLoggedIn();

      if (!loggedIn) {
        router.replace("/login");
        return;
      }

      const state = await getBusState();
      setBusState(state);
    };

    checkAuth();
  }, []);

  const handleBookSeat = async () => {
    setBookingLoading(true);

    try {
      const updated = await bookSeat();
      setBusState(updated);
      setShowSuccessModal(true);
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <>
      <ScrollView
        style={{
          flex: 1,
          backgroundColor: appTheme.background,
        }}
        contentContainerStyle={{
          paddingBottom: 40,
        }}
      >
        {/* Header */}
        <View
          style={{
            backgroundColor: "#D32F2F",
            paddingTop: 70,
            paddingBottom: 50,
            paddingHorizontal: 24,
            borderBottomLeftRadius: 40,
            borderBottomRightRadius: 40,
          }}
        >
          <View
            style={{
              position: "absolute",
              top: -50,
              right: -50,
              width: 200,
              height: 200,
              borderRadius: 100,
              backgroundColor: appTheme.surface,
              opacity: 0.08,
            }}
          />

          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
            }}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: "rgba(255, 255, 255, 0.8)",
                  fontSize: 14,
                  marginBottom: 4,
                  letterSpacing: 0.5,
                }}
              >
                Current Route
              </Text>

              <Text
                style={{
                  color: "white",
                  fontSize: 32,
                  fontWeight: "800",
                }}
              >
                Koforidua → Accra
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => router.push("/profile")}
              style={{
                width: 50,
                height: 50,
                borderRadius: 25,
                backgroundColor: "rgba(255, 255, 255, 0.2)",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Ionicons name="person" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

      <View
        style={{
          paddingHorizontal: 24,
          marginTop: -30,
          zIndex: 1,
        }}
      >
        <View
          style={{
            ...cardStyle(),
            borderRadius: 28,
            padding: 22,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
              marginBottom: 12,
            }}
          >
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text
                style={{
                  color: "#D32F2F",
                  fontSize: 12,
                  fontWeight: "700",
                  textTransform: "uppercase",
                  letterSpacing: 1,
                }}
              >
                Agent Alert
              </Text>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "800",
                  marginTop: 8,
                  color: "#1A1A1A",
                }}
              >
                {busState?.agentMessage ?? "Loading live agent status..."}
              </Text>
            </View>

            {Platform.OS === "web" ? (
              <TouchableOpacity
                onPress={() => router.push({ pathname: "/agent" } as any)}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 14,
                  backgroundColor: appTheme.primarySoft,
                }}
              >
                <Text
                  style={{
                    color: appTheme.primary,
                    fontWeight: "700",
                  }}
                >
                  Agent Panel
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={{ marginTop: 8, backgroundColor: appTheme.primarySoft, padding: 12, borderRadius: 14 }}>
            <Text style={{ color: appTheme.primary, fontWeight: "700" }}>{statusLabel}</Text>
            <Text style={{ color: appTheme.muted, lineHeight: 22, marginTop: 4 }}>
              {busState?.agentNote ?? "Agent updates will appear here when a bus is activated or loading."}
            </Text>
          </View>
        </View>
      </View>

      {/* Main Content */}
      <View style={{ paddingHorizontal: 24, paddingTop: 28 }}>
        <Text
          style={{
            fontSize: 22,
            fontWeight: "700",
            color: "#1A1A1A",
            marginBottom: 20,
          }}
        >
          Currently Loading
        </Text>

        {/* ACTIVE BUS */}
        <View
          style={{
              ...cardStyle(),
              borderRadius: 28,
              padding: 28,
              marginBottom: 30,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 8,
              }}
            >
              <MaterialCommunityIcons
                name="bus"
                size={22}
                color={appTheme.primary}
              />
              <Text
                style={{
                  fontSize: 28,
                  fontWeight: "800",
                  marginLeft: 10,
                }}
              >
                {activeBus.name}
              </Text>
            </View>

            <Text style={{ marginLeft: 40, color: "#666" }}>
              Driver: {activeBus.driver}
            </Text>

            {/* Fare */}
            <View
              style={{
                backgroundColor: "#FFF5F5",
                borderRadius: 16,
                padding: 16,
                marginVertical: 20,
              }}
            >
              <Text style={{ color: appTheme.primary }}>Fare</Text>
              <Text style={{ fontSize: 28, fontWeight: "800" }}>
                GHS {fare}
              </Text>
            </View>

            {/* Progress */}
            <View style={{ marginBottom: 20 }}>
              <Text>
                Seats: {seatsFilled}/{activeBus.totalSeats}
              </Text>

              <View
                style={{
                  height: 12,
                  backgroundColor: "#E8E8E8",
                  borderRadius: 10,
                  marginTop: 8,
                }}
              >
                <View
                  style={{
                    width: `${progress}%`,
                    height: "100%",
                    backgroundColor: appTheme.primary,
                    borderRadius: 10,
                  }}
                />
              </View>
            </View>

            {/* Book */}
            <TouchableOpacity
              onPress={handleBookSeat}
              disabled={bookingLoading}
              style={{
                backgroundColor: "#D32F2F",
                padding: 18,
                borderRadius: 18,
                alignItems: "center",
                opacity: bookingLoading ? 0.7 : 1,
              }}
            >
              <Text style={{ color: "#fff", fontWeight: "700" }}>
                {bookingLoading ? "Booking..." : "Book Seat"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* QUEUED BUSES */}
          <Text style={{ fontSize: 20, fontWeight: "700" }}>
            Upcoming Vehicles
          </Text>

          {queuedBuses.map((bus) => (
            <View
              key={bus.id}
              style={{
                padding: 18,
                backgroundColor: appTheme.surface,
                marginTop: 12,
                borderRadius: 18,
                opacity: 0.8,
              }}
            >
              <Text>{bus.name}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* MODALS */}
      <Modal visible={showBookingModal} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.25)", justifyContent: "center", alignItems: "center", padding: 24 }}>
          <View style={{ width: "100%", maxWidth: 340, backgroundColor: "#FFFFFF", borderRadius: 24, padding: 24 }}>
            <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 8 }}>Book your seat</Text>
            <Text style={{ color: "#666666", lineHeight: 22, marginBottom: 20 }}>
              One click reserves your place on the active bus and updates the live seat count.
            </Text>
            <TouchableOpacity
              onPress={() => setShowBookingModal(false)}
              style={{ backgroundColor: "#D32F2F", paddingVertical: 12, borderRadius: 14, alignItems: "center" }}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showPaymentModal} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.25)", justifyContent: "center", alignItems: "center", padding: 24 }}>
          <View style={{ width: "100%", maxWidth: 340, backgroundColor: "#FFFFFF", borderRadius: 24, padding: 24 }}>
            <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 8 }}>Payment</Text>
            <Text style={{ color: "#666666", lineHeight: 22 }}>Payment flow will be connected next if you want to expand this screen.</Text>
          </View>
        </View>
      </Modal>

      <Modal visible={showSuccessModal} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.25)", justifyContent: "center", alignItems: "center", padding: 24 }}>
          <View style={{ width: "100%", maxWidth: 340, backgroundColor: "#FFFFFF", borderRadius: 24, padding: 24 }}>
            <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 8 }}>Booking confirmed</Text>
            <Text style={{ color: "#666666", lineHeight: 22, marginBottom: 20 }}>
              Your seat was reserved successfully and the bus state has been refreshed.
            </Text>
            <TouchableOpacity
              onPress={() => setShowSuccessModal(false)}
              style={{ backgroundColor: "#D32F2F", paddingVertical: 12, borderRadius: 14, alignItems: "center" }}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}