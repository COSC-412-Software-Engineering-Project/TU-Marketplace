import React, { useMemo, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  StatusBar,
  Keyboard,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

type Category =
  | "All"
  | "Textbooks"
  | "Electronics"
  | "Dorm"
  | "Furniture"
  | "Clothing"
  | "Other";
type Tab = "Home" | "Create" | "My Listings" | "Profile";
type Listing = {
  id: number;
  title: string;
  price: number;
  category: Exclude<Category, "All">;
  condition: string;
  emoji: string;
  description: string;
  location: string;
};

const YELLOW = "#F5BE32";
const INK = "#191919";
const BG = "#F7F7F5";
const categories: Category[] = [
  "All",
  "Textbooks",
  "Electronics",
  "Dorm",
  "Furniture",
  "Clothing",
  "Other",
];
const listings: Listing[] = [
  {
    id: 1,
    title: "TI-84 Plus Calculator",
    price: 40,
    category: "Electronics",
    condition: "Good",
    emoji: "🧮",
    description: "Works great. Charging cable included.",
    location: "University Union",
  },
  {
    id: 2,
    title: "Desk Lamp",
    price: 15,
    category: "Dorm",
    condition: "Like New",
    emoji: "💡",
    description: "Adjustable LED desk lamp for late-night studying.",
    location: "Cook Library",
  },
  {
    id: 3,
    title: "Calculus Textbook",
    price: 25,
    category: "Textbooks",
    condition: "Good",
    emoji: "📚",
    description: "Clean pages with a few highlighted sections.",
    location: "College of Liberal Arts",
  },
  {
    id: 4,
    title: "Mini Fridge",
    price: 65,
    category: "Dorm",
    condition: "Good",
    emoji: "🧊",
    description: "Perfect for a dorm room. Pickup on campus.",
    location: "West Village",
  },
  {
    id: 5,
    title: "Office Chair",
    price: 30,
    category: "Furniture",
    condition: "Good",
    emoji: "🪑",
    description: "Comfortable chair, no tears.",
    location: "Science Complex",
  },
  {
    id: 6,
    title: "Towson Hoodie",
    price: 20,
    category: "Clothing",
    condition: "Like New",
    emoji: "👕",
    description: "Size medium, barely worn.",
    location: "University Union",
  },
];

export default function HomeScreen() {
  const [tab, setTab] = useState<Tab>("Home");
  const [category, setCategory] = useState<Category>("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Listing | null>(null);
  const filtered = useMemo(
    () =>
      listings.filter(
        (item) =>
          (category === "All" || item.category === category) &&
          `${item.title} ${item.category} ${item.description}`
            .toLowerCase()
            .includes(search.toLowerCase().trim()),
      ),
    [category, search],
  );

  const goTab = (next: Tab) => {
    Keyboard.dismiss();
    setSelected(null);
    setTab(next);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.screen}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
        >
          {tab === "Home" && selected ? (
            <>
              <Pressable onPress={() => setSelected(null)} style={styles.back}>
                <Ionicons name="chevron-back" size={19} color={INK} />
                <Text style={styles.backText}>Back to listings</Text>
              </Pressable>
              <View style={styles.detailImage}>
                <Text style={styles.detailEmoji}>{selected.emoji}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailPrice}>
                  ${selected.price.toFixed(2)}
                </Text>
                <Text style={styles.available}>AVAILABLE</Text>
              </View>
              <Text style={styles.detailTitle}>{selected.title}</Text>
              <Text style={styles.muted}>
                {selected.condition} · {selected.category}
              </Text>
              <View style={styles.infoCard}>
                <Text style={styles.overline}>THE DETAILS</Text>
                <Text style={styles.description}>{selected.description}</Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.overline}>MEET ON CAMPUS</Text>
                <Text style={styles.cardHeading}>{selected.location}</Text>
                <Text style={styles.muted}>
                  Arrange a public, on-campus meetup with the seller.
                </Text>
              </View>
              <View style={styles.infoCard}>
                <Text style={styles.overline}>YOUR CAMPUS SELLER</Text>
                <Text style={styles.cardHeading}>Towson student</Text>
                <Text style={styles.muted}>
                  Seller contact information will appear here when we connect
                  the backend.
                </Text>
              </View>
            </>
          ) : tab === "Home" ? (
            <>
              <View style={styles.topRow}>
                <View>
                  <Text style={styles.brand}>TU Marketplace.</Text>
                  <Text style={styles.brandCaption}>
                    TOWSON STUDENT MARKETPLACE
                  </Text>
                </View>
                <View style={styles.towsonPill}>
                  <Text style={styles.towsonText}>TOWSON 🐯</Text>
                </View>
              </View>
              <Text style={styles.headline}>
                Campus finds.{"\n"}Student prices.
              </Text>
              <Text style={styles.subtitle}>Less spending. More living.</Text>
              <View style={styles.yellowBanner}>
                <Text style={styles.bannerTitle}>
                  Pass it on. Make room for next.
                </Text>
                <Text style={styles.bannerText}>
                  Your unused essential is someone's great find.
                </Text>
              </View>
              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={20} color="#777" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search books, dorm essentials & more"
                  placeholderTextColor="#969696"
                  value={search}
                  onChangeText={setSearch}
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                />
              </View>
              <View style={styles.chips}>
                {categories.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setCategory(c)}
                    style={[styles.chip, category === c && styles.activeChip]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        category === c && styles.activeChipText,
                      ]}
                    >
                      {c}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionTitle}>Fresh on campus</Text>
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
                    <Pressable
                      key={item.id}
                      style={styles.product}
                      onPress={() => setSelected(item)}
                    >
                      <View style={styles.productImage}>
                        <Text style={styles.productEmoji}>{item.emoji}</Text>
                      </View>
                      <View style={styles.productBody}>
                        <Text style={styles.productPrice}>
                          ${item.price.toFixed(2)}
                        </Text>
                        <Text style={styles.productTitle} numberOfLines={2}>
                          {item.title}
                        </Text>
                        <Text style={styles.productMeta}>
                          {item.condition} · {item.category}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
            </>
          ) : (
            <>
              <Text style={styles.overline}>TU MARKETPLACE</Text>
              <Text style={styles.headline}>
                {tab === "Create"
                  ? "Make someone’s\nnext great find."
                  : tab === "My Listings"
                    ? "Your listings."
                    : "Your campus\naccount."}
              </Text>
              <Text style={styles.subtitle}>
                {tab === "Create"
                  ? "A good photo and honest details go a long way."
                  : tab === "My Listings"
                    ? "Everything you post will appear here."
                    : "Made for verified Towson students."}
              </Text>
              <View style={styles.placeholder}>
                <Ionicons
                  name={
                    tab === "Create"
                      ? "add-circle-outline"
                      : tab === "My Listings"
                        ? "pricetag-outline"
                        : "person-circle-outline"
                  }
                  size={54}
                  color="#777"
                />
                <Text style={styles.placeholderTitle}>
                  {tab === "Create"
                    ? "Create a listing"
                    : tab === "My Listings"
                      ? "No listings yet"
                      : "Student profile"}
                </Text>
                <Text style={styles.placeholderText}>
                  {tab === "Create"
                    ? "The listing form is coming next."
                    : tab === "My Listings"
                      ? "Your posted items will show up here."
                      : "Sign in and verification will be added later."}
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
              onPress={() => goTab(name)}
            >
              <Ionicons
                name={tab === name ? activeIcon : inactiveIcon}
                size={23}
                color={tab === name ? INK : "#888"}
              />
              <Text style={[styles.navLabel, tab === name && styles.navActive]}>
                {name}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  screen: { flex: 1, backgroundColor: BG },
  scroll: {
    padding: 20,
    paddingTop: Platform.OS === "android" ? 30 : 14,
    paddingBottom: 28,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 27,
  },
  brand: { fontSize: 23, fontWeight: "900", color: INK, letterSpacing: -1 },
  brandCaption: {
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "#777",
    marginTop: 3,
  },
  towsonPill: {
    borderWidth: 1,
    borderColor: "#e4e4df",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  towsonText: { fontSize: 9, fontWeight: "800" },
  headline: {
    fontSize: 35,
    lineHeight: 38,
    fontWeight: "900",
    letterSpacing: -1.5,
    color: INK,
    marginBottom: 8,
  },
  subtitle: { color: "#888", fontSize: 13, marginBottom: 21 },
  yellowBanner: {
    backgroundColor: YELLOW,
    padding: 16,
    borderRadius: 13,
    marginBottom: 18,
  },
  bannerTitle: { fontSize: 15, fontWeight: "900", color: INK, marginBottom: 5 },
  bannerText: { fontSize: 11, color: "#4d3b12" },
  searchBox: {
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: "#fff",
    borderRadius: 11,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: "#efefeb",
    marginBottom: 15,
  },
  searchInput: { flex: 1, fontSize: 12, color: INK },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 26 },
  chip: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: "#fff",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#eeeeeb",
  },
  activeChip: { backgroundColor: INK, borderColor: INK },
  chipText: { fontSize: 11, fontWeight: "700", color: "#444" },
  activeChipText: { color: "#fff" },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 13,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: INK,
    letterSpacing: -0.4,
  },
  count: { fontSize: 11, color: "#999" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 13,
  },
  product: {
    width: "48%",
    backgroundColor: "#fff",
    borderRadius: 13,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#f0f0ed",
  },
  productImage: {
    height: 135,
    backgroundColor: "#eeeae2",
    alignItems: "center",
    justifyContent: "center",
  },
  productEmoji: { fontSize: 66 },
  productBody: { padding: 12 },
  productPrice: { fontSize: 18, fontWeight: "900", color: INK },
  productTitle: { fontSize: 13, fontWeight: "800", color: INK, marginTop: 5 },
  productMeta: { fontSize: 10, color: "#999", marginTop: 7 },
  nav: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#ececec",
    paddingTop: 11,
    paddingBottom: Platform.OS === "ios" ? 8 : 12,
  },
  navItem: { flex: 1, alignItems: "center", gap: 4 },
  navLabel: { fontSize: 10, color: "#888", fontWeight: "600" },
  navActive: { color: INK, fontWeight: "900" },
  back: { flexDirection: "row", alignItems: "center", marginBottom: 18 },
  backText: { fontWeight: "700", fontSize: 13 },
  detailImage: {
    height: 280,
    backgroundColor: "#eae6df",
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  detailEmoji: { fontSize: 112 },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 19,
  },
  detailPrice: { fontSize: 28, fontWeight: "900" },
  available: {
    fontSize: 9,
    fontWeight: "800",
    backgroundColor: "#e9efdb",
    padding: 6,
    borderRadius: 4,
  },
  detailTitle: {
    fontSize: 25,
    fontWeight: "900",
    marginTop: 11,
    marginBottom: 6,
  },
  muted: { color: "#888", fontSize: 12, lineHeight: 19 },
  infoCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 17,
    marginTop: 18,
  },
  overline: {
    color: "#888",
    fontWeight: "900",
    fontSize: 10,
    letterSpacing: 1.2,
    marginBottom: 9,
  },
  description: { fontSize: 13, lineHeight: 21 },
  cardHeading: { fontSize: 16, fontWeight: "900", marginBottom: 5 },
  placeholder: {
    backgroundColor: "#fff",
    padding: 28,
    borderRadius: 16,
    alignItems: "center",
    marginTop: 18,
    gap: 12,
  },
  placeholderTitle: { fontSize: 19, fontWeight: "900" },
  placeholderText: {
    textAlign: "center",
    fontSize: 13,
    color: "#777",
    lineHeight: 20,
  },
  empty: { padding: 35, alignItems: "center", gap: 10 },
  emptyText: { fontSize: 17, fontWeight: "800" },
});
