import { useState, useRef, type ComponentProps } from "react";
import {
  View,
  Text,
  FlatList,
  Dimensions,
  TouchableOpacity,
} from "react-native";
import { router } from "expo-router";
import { Ionicons, MaterialCommunityIcons, Feather } from "@expo/vector-icons";
import { setItem } from "@/src/utils/storage";

const { width } = Dimensions.get("window");

type OnboardingSlide = {
  id: string;
  title: string;
  description: string;
  icon:
    | "people-outline"
    | "chart-timeline-variant"
    | "bell";
  iconFamily: "Ionicons" | "MaterialCommunityIcons" | "Feather";
};

const slides: OnboardingSlide[] = [
  {
    id: "1",
    title: "Skip Station Queues",
    description:
      "Join transport queues remotely without waiting at the terminal.",
    icon: "people-outline",
    iconFamily: "Ionicons",
  },
  {
    id: "2",
    title: "Track Queue Progress",
    description:
      "See live queue updates, seat availability, and departure estimates.",
    icon: "chart-timeline-variant",
    iconFamily: "MaterialCommunityIcons",
  },
  {
    id: "3",
    title: "Travel Smarter",
    description:
      "Receive alerts when it's time to board and avoid unnecessary waiting.",
    icon: "bell",
    iconFamily: "Feather",
  },
];

export default function OnboardingScreen() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef<FlatList<OnboardingSlide> | null>(null);

  const completeOnboarding = async () => {
    await setItem("onboardingCompleted", "true");
    router.replace("/login");
  };

  const handleNext = async () => {
    if (currentIndex < slides.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      flatListRef.current?.scrollToIndex({
        index: nextIndex,
        animated: true,
      });
    } else {
      await completeOnboarding();
    }
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#FAFAFA",
      }}
    >
      {/* Decorative background shape */}
      <View
        style={{
          position: "absolute",
          top: -150,
          left: -100,
          width: 350,
          height: 350,
          borderRadius: 175,
          backgroundColor: "#D32F2F",
          opacity: 0.06,
        }}
      />

      {/* Skip Button */}
      <TouchableOpacity
        onPress={completeOnboarding}
        style={{
          position: "absolute",
          top: 60,
          right: 24,
          zIndex: 10,
          backgroundColor: "rgba(211, 47, 47, 0.08)",
          paddingHorizontal: 16,
          paddingVertical: 8,
          borderRadius: 20,
        }}
      >
        <Text
          style={{
            color: "#D32F2F",
            fontSize: 14,
            fontWeight: "600",
            letterSpacing: 0.5,
          }}
        >
          Skip
        </Text>
      </TouchableOpacity>

      {/* Slides */}
      <FlatList
        ref={flatListRef}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        onMomentumScrollEnd={(event) => {
          const index = Math.round(
            event.nativeEvent.contentOffset.x / width
          );
          setCurrentIndex(index);
        }}
        renderItem={({ item }) => (
          <View
            style={{
              width,
              justifyContent: "center",
              alignItems: "center",
              paddingHorizontal: 32,
            }}
          >
            {/* Illustration Container */}
            <View
              style={{
                width: 240,
                height: 240,
                borderRadius: 120,
                backgroundColor: "#FFFFFF",
                marginBottom: 48,
                justifyContent: "center",
                alignItems: "center",
                shadowColor: "#D32F2F",
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.12,
                shadowRadius: 24,
                elevation: 8,
              }}
            >
              {/* Inner accent ring with icon */}
              <View
                style={{
                  width: 200,
                  height: 200,
                  borderRadius: 100,
                  backgroundColor: "#FFF5F5",
                  borderWidth: 3,
                  borderColor: "rgba(211, 47, 47, 0.15)",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                {item.iconFamily === "Ionicons" && (
                  <Ionicons
                    name={item.icon as ComponentProps<typeof Ionicons>["name"]}
                    size={80}
                    color="#D32F2F"
                  />
                )}
                {item.iconFamily === "MaterialCommunityIcons" && (
                  <MaterialCommunityIcons
                    name={item.icon as ComponentProps<typeof MaterialCommunityIcons>["name"]}
                    size={80}
                    color="#D32F2F"
                  />
                )}
                {item.iconFamily === "Feather" && (
                  <Feather
                    name={item.icon as ComponentProps<typeof Feather>["name"]}
                    size={80}
                    color="#D32F2F"
                  />
                )}
              </View>
            </View>

            <Text
              style={{
                fontSize: 32,
                fontWeight: "800",
                color: "#1A1A1A",
                textAlign: "center",
                marginBottom: 16,
                letterSpacing: -0.5,
              }}
            >
              {item.title}
            </Text>

            <View
              style={{
                width: 40,
                height: 4,
                backgroundColor: "#D32F2F",
                borderRadius: 2,
                marginBottom: 20,
              }}
            />

            <Text
              style={{
                fontSize: 16,
                color: "#666666",
                textAlign: "center",
                lineHeight: 26,
                paddingHorizontal: 16,
              }}
            >
              {item.description}
            </Text>
          </View>
        )}
      />

      {/* Bottom Section */}
      <View
        style={{
          paddingHorizontal: 24,
          paddingBottom: 50,
          backgroundColor: "#FFFFFF",
          borderTopLeftRadius: 32,
          borderTopRightRadius: 32,
          paddingTop: 32,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.05,
          shadowRadius: 12,
          elevation: 10,
        }}
      >
        {/* Dots */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "center",
            marginBottom: 32,
          }}
        >
          {slides.map((_, index) => (
            <View
              key={index}
              style={{
                width: currentIndex === index ? 28 : 10,
                height: 10,
                borderRadius: 5,
                backgroundColor:
                  currentIndex === index ? "#D32F2F" : "#E8E8E8",
                marginHorizontal: 5,
              }}
            />
          ))}
        </View>

        {/* Next Button */}
        <TouchableOpacity
          onPress={handleNext}
          style={{
            backgroundColor: "#D32F2F",
            paddingVertical: 18,
            borderRadius: 16,
            alignItems: "center",
            shadowColor: "#D32F2F",
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.35,
            shadowRadius: 12,
            elevation: 8,
          }}
        >
          <Text
            style={{
              color: "#FFFFFF",
              fontSize: 18,
              fontWeight: "700",
              letterSpacing: 0.5,
            }}
          >
            {currentIndex === slides.length - 1
              ? "Get Started"
              : "Next"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
