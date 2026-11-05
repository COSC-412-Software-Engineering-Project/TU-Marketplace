import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  StatusBar,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Listing,
  ListingInput,
  Category,
  CATEGORIES,
  MOCK_USER_ID,
  availableListings,
  updateOwnedListing,
  deleteOwnedListing,
} from "../listings/model";
import { initialListings } from "../listings/mock-data";
import { ListingCard } from "../listings/ListingCard";
import { ListingDetails } from "../listings/ListingDetails";
import { ListingForm } from "../listings/ListingForm";
import { MyListings } from "../listings/MyListings";
import { styles } from "../listings/styles";
import { ui } from "../listings/ui";

type Tab = "Home" | "Create" | "My Listings" | "Profile";

export default function HomeScreen() {
  const [tab, setTab] = useState<Tab>("Home");
  const [homeTab, setHomeTab] = useState<"available" | "suggested">(
    "available",
  );
  const [listings, setListings] = useState<Listing[]>(initialListings);
  const [category, setCategory] = useState<Category | "All">("All");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const sequence = useRef(0);
  const selected = listings.find((item) => item.id === selectedId);
  const editing = listings.find(
    (item) => item.id === editingId && item.sellerId === MOCK_USER_ID,
  );
  const filtered = useMemo(
    () => availableListings(listings, category, search),
    [listings, category, search],
  );
  const mine = listings.filter((item) => item.sellerId === MOCK_USER_ID);

  function goTab(next: Tab) {
    Keyboard.dismiss();
    setSelectedId(null);
    setEditingId(null);
    setNotice("");
    setTab(next);
  }
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [tab, selectedId, editingId]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (editingId) {
          setEditingId(null);
          return true;
        }
        if (selectedId) {
          setSelectedId(null);
          return true;
        }
        if (tab !== "Home") {
          goTab("Home");
          return true;
        }
        return false;
      },
    );
    return () => subscription.remove();
  }, [tab, selectedId, editingId]);

  function save(input: ListingInput) {
    if (editing) {
      setListings((previous) =>
        updateOwnedListing(previous, editing.id, MOCK_USER_ID, input),
      );
      setNotice("Listing updated.");
    } else {
      const listing: Listing = {
        ...input,
        id: `local-${Date.now()}-${++sequence.current}`,
        sellerId: MOCK_USER_ID,
        status: "Available",
        createdAt: new Date().toISOString(),
      };
      setListings((previous) => [listing, ...previous]);
      setCategory("All");
      setSearch("");
      setNotice("Listing created! It is now visible in Home and My Listings.");
    }
    setEditingId(null);
    setSelectedId(null);
    setTab("My Listings");
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
        >
          {notice ? (
            <View style={ui.notice} accessibilityLiveRegion="polite">
              <Text>{notice}</Text>
            </View>
          ) : null}
          {editing ? (
            <ListingForm
              key={editing.id}
              listing={editing}
              onSave={save}
              onCancel={() => setEditingId(null)}
            />
          ) : selected ? (
            <ListingDetails
              key={selected.id}
              listing={selected}
              onBack={() => setSelectedId(null)}
            />
          ) : tab === "Create" ? (
            <ListingForm
              key="create"
              onSave={save}
              onCancel={() => goTab("Home")}
            />
          ) : tab === "My Listings" ? (
            <MyListings
              listings={mine}
              onView={(item) => {
                setNotice("");
                setSelectedId(item.id);
              }}
              onEdit={(item) => {
                setNotice("");
                setEditingId(item.id);
              }}
              onCreate={() => goTab("Create")}
              onSold={(id) => {
                setListings((previous) =>
                  updateOwnedListing(previous, id, MOCK_USER_ID, {
                    status: "Sold",
                  }),
                );
                setNotice(
                  "Marked as Sold. This listing is no longer in the public feed.",
                );
              }}
              onDelete={(id) => {
                setListings((previous) =>
                  deleteOwnedListing(previous, id, MOCK_USER_ID),
                );
                setNotice("Listing deleted.");
              }}
            />
          ) : tab === "Home" ? (
            <>
              <View style={styles.topRow}>
                <Text style={styles.brand}>TU Marketplace</Text>
                <View style={styles.towsonPill}>
                  <Text style={styles.towsonText}>TOWSON 🐯</Text>
                </View>
              </View>
              <Text style={styles.homeDescription}>
                Buy and sell with Towson students.
              </Text>
              <View style={homeTabStyles.container}>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityLabel="Available Items"
                  accessibilityState={{ selected: homeTab === "available" }}
                  onPress={() => setHomeTab("available")}
                  style={[
                    homeTabStyles.tab,
                    homeTab === "available" && homeTabStyles.activeTab,
                  ]}
                >
                  <Ionicons name="cube-outline" size={16} color="#191919" />
                  <Text style={homeTabStyles.label}>Available Items</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityLabel="Suggested for You"
                  accessibilityState={{ selected: homeTab === "suggested" }}
                  onPress={() => setHomeTab("suggested")}
                  style={[
                    homeTabStyles.tab,
                    homeTab === "suggested" && homeTabStyles.activeTab,
                  ]}
                >
                  <Ionicons name="sparkles-outline" size={16} color="#191919" />
                  <Text style={homeTabStyles.label}>Suggested for You</Text>
                </Pressable>
              </View>
              {homeTab === "available" ? (
                <>
                  <View style={styles.searchBox}>
                    <Ionicons name="search-outline" size={20} color="#777" />
                    <TextInput
                      style={styles.searchInput}
                      accessibilityLabel="Search listings"
                      placeholder="Search books, dorm essentials & more"
                      placeholderTextColor="#969696"
                      value={search}
                      onChangeText={setSearch}
                      returnKeyType="search"
                      clearButtonMode="while-editing"
                    />
                  </View>
                  <View style={styles.chips}>
                    {(["All", ...CATEGORIES] as const).map((value) => (
                      <Pressable
                        key={value}
                        accessibilityRole="button"
                        accessibilityState={{ selected: category === value }}
                        onPress={() => setCategory(value)}
                        style={[
                          styles.chip,
                          category === value && styles.activeChip,
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            category === value && styles.activeChipText,
                          ]}
                        >
                          {value}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.sectionRow}>
                    <Text style={styles.sectionTitle}>Available Listings</Text>
                    <Text style={styles.count}>{filtered.length} items</Text>
                  </View>
                  {filtered.length === 0 ? (
                    <View style={styles.empty}>
                      <Ionicons name="bag-outline" size={34} color="#aaa" />
                      <Text style={styles.emptyText}>No listings found</Text>
                      <Text style={styles.muted}>
                        Try another search or category.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.grid}>
                      {filtered.map((item) => (
                        <ListingCard
                          key={item.id}
                          listing={item}
                          onPress={() => setSelectedId(item.id)}
                        />
                      ))}
                    </View>
                  )}
                </>
              ) : (
                <View style={styles.infoCard}>
                  <Ionicons name="sparkles-outline" size={32} color="#D49A00" />
                  <Text style={styles.cardHeading}>Suggested for You</Text>
                  <Text style={styles.muted}>
                    Personalized recommendations based on your recent searches
                    will appear here once the AI backend is connected.
                  </Text>
                </View>
              )}
            </>
          ) : (
            <>
              <Text style={styles.overline}>TU MARKETPLACE</Text>
              <Text style={styles.headline}>Your campus account.</Text>
              <View style={styles.placeholder}>
                <Ionicons name="person-circle-outline" size={54} color="#777" />
                <Text style={styles.placeholderTitle}>Student profile</Text>
                <Text style={styles.placeholderText}>
                  You are using a mock student account. Sign in and Towson
                  verification will be connected later.
                </Text>
              </View>
            </>
          )}
        </ScrollView>
        <View style={styles.nav}>
          {(
            [
              ["Home", "grid-outline", "grid"],
              ["Create", "add-circle-outline", "add-circle"],
              ["My Listings", "pricetag-outline", "pricetag"],
              ["Profile", "person-outline", "person"],
            ] as const
          ).map(([name, inactiveIcon, activeIcon]) => (
            <Pressable
              key={name}
              style={styles.navItem}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === name }}
              onPress={() => goTab(name)}
            >
              <Ionicons
                name={tab === name ? activeIcon : inactiveIcon}
                size={23}
                color={tab === name ? "#191919" : "#888"}
              />
              <Text style={[styles.navLabel, tab === name && styles.navActive]}>
                {name}
              </Text>
            </Pressable>
          ))}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const homeTabStyles = StyleSheet.create({
  container: {
    flexDirection: "row",
    gap: 8,
    marginTop: 16,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 12,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: "#F3F3F3",
    borderWidth: 1,
    borderColor: "transparent",
  },
  activeTab: {
    backgroundColor: "#FFF3CE",
    borderColor: "#F5BE32",
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: "#191919",
  },
});
