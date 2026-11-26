import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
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
} from "../listings/model";
import {
  api,
  isApiError,
  prepareImagesForSave,
  userMessage,
  type Recommendations,
} from "../api";
import { useAuth } from "../auth/AuthProvider";
import { ListingCard } from "../listings/ListingCard";
import { ListingDetails } from "../listings/ListingDetails";
import { ListingForm } from "../listings/ListingForm";
import { MyListings } from "../listings/MyListings";
import { styles } from "../listings/styles";
import { Action, ui } from "../listings/ui";

type Tab = "Home" | "Create" | "My Listings" | "Profile";
type LoadStatus = "idle" | "loading" | "ready" | "error";

export default function HomeScreen() {
  const [tab, setTab] = useState<Tab>("Home");
  const [homeTab, setHomeTab] = useState<"available" | "suggested">(
    "available",
  );
  // Home feed: Available listings from GET /listings (api-integration-contract.md §7, endpoint 4).
  const [feed, setFeed] = useState<Listing[]>([]);
  const [feedStatus, setFeedStatus] = useState<LoadStatus>("loading");
  const [feedError, setFeedError] = useState("");
  const [feedVersion, setFeedVersion] = useState(0);
  // My Listings: Available + Sold from GET /me/listings (endpoint 6).
  const [mine, setMine] = useState<Listing[]>([]);
  const [mineStatus, setMineStatus] = useState<LoadStatus>("idle");
  const [mineError, setMineError] = useState("");
  // Suggested for You: GET /recommendations (endpoint 12), loaded only when the tab is selected.
  const [suggested, setSuggested] = useState<Recommendations | null>(null);
  const [suggestedStatus, setSuggestedStatus] = useState<LoadStatus>("idle");
  const [suggestedError, setSuggestedError] = useState("");
  const [category, setCategory] = useState<Category | "All">("All");
  // `search` is what is typed; `submittedQuery` is the last search the student submitted (FL-2).
  const [search, setSearch] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");
  // Session from Supabase Auth (src/auth/AuthProvider.tsx); Profile shows the email and Log out.
  const auth = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  // New listings use the signed-in student's email as their read-only contact email.
  const accountEmail = auth.status === "signedIn" ? auth.user?.email || undefined : undefined;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const feedRequest = useRef(0);
  const selected =
    mine.find((item) => item.id === selectedId) ??
    feed.find((item) => item.id === selectedId) ??
    suggested?.items.find((item) => item.id === selectedId);
  // `mine` only ever holds the signed-in student's own listings, so this is the ownership guard.
  const editing = mine.find((item) => item.id === editingId);

  function goTab(next: Tab) {
    Keyboard.dismiss();
    setSelectedId(null);
    setEditingId(null);
    setNotice("");
    setErrorNotice("");
    setTab(next);
  }

  const loadFeed = useCallback(
    async (query: string, chip: Category | "All") => {
      const requestId = ++feedRequest.current;
      setFeedStatus("loading");
      setFeedError("");
      try {
        const items = await api.getListings({ q: query, category: chip });
        if (requestId !== feedRequest.current) return; // a newer request replaced this one
        setFeed(items);
        setFeedStatus("ready");
      } catch (error) {
        if (requestId !== feedRequest.current) return;
        setFeedError(userMessage(error, "Couldn't load listings."));
        setFeedStatus("error");
      }
    },
    [],
  );

  const loadMine = useCallback(async () => {
    setMineStatus("loading");
    setMineError("");
    try {
      setMine(await api.getMyListings());
      setMineStatus("ready");
    } catch (error) {
      setMineError(userMessage(error, "Couldn't load your listings."));
      setMineStatus("error");
    }
  }, []);

  const loadSuggested = useCallback(async () => {
    setSuggestedStatus("loading");
    setSuggestedError("");
    try {
      setSuggested(await api.getRecommendations());
      setSuggestedStatus("ready");
    } catch (error) {
      setSuggestedError(userMessage(error, "Couldn't load suggestions."));
      setSuggestedStatus("error");
    }
  }, []);

  // The feed reloads when the submitted search or the category chip changes, never while typing.
  useEffect(() => {
    void loadFeed(submittedQuery, category);
  }, [submittedQuery, category, feedVersion, loadFeed]);

  useEffect(() => {
    if (tab === "My Listings") void loadMine();
  }, [tab, loadMine]);

  useEffect(() => {
    if (tab === "Home" && homeTab === "suggested") void loadSuggested();
  }, [tab, homeTab, loadSuggested]);

  /** Search key or search icon: run GET /listings and record the search (FL-2, contract §9). */
  function submitSearch() {
    const query = search.trim();
    Keyboard.dismiss();
    if (query === submittedQuery) setFeedVersion((version) => version + 1);
    else setSubmittedQuery(query);
    if (query.length >= 2) {
      // Recording failures never block searching (contract §7, endpoint 11).
      void api.recordSearch(query, category).catch(() => undefined);
    }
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

  /** Create (POST /listings) or edit (PUT /listings/:id). Errors are shown by ListingForm. */
  async function save(input: ListingInput) {
    setNotice("");
    setErrorNotice("");
    // Upload new photos first (contract §8.1). If any upload fails this throws, the form shows the
    // error under Photos, and no listing is created or changed.
    const prepared = await prepareImagesForSave(input.images);
    const payload = { ...input, images: prepared.images };
    let saved: Listing;
    try {
      saved = editing
        ? await api.updateListing(editing.id, payload)
        : await api.createListing(payload);
    } catch (error) {
      // Express answered with an error, so the listing was not saved and the photos uploaded just
      // now are unused: remove them (best effort; retrying uploads the local photos again). After a
      // timeout or network error the save may still have succeeded, so the photos are kept.
      if (isApiError(error) && error.status >= 400) void prepared.discardUploads();
      throw error;
    }
    if (editing) {
      const updated = saved;
      setMine((previous) =>
        previous.map((item) => (item.id === updated.id ? updated : item)),
      );
      setFeed((previous) =>
        updated.status === "Available"
          ? previous.map((item) => (item.id === updated.id ? updated : item))
          : previous.filter((item) => item.id !== updated.id),
      );
      setNotice("Listing updated.");
    } else {
      const created = saved;
      setMine((previous) => [
        created,
        ...previous.filter((item) => item.id !== created.id),
      ]);
      setCategory("All");
      setSearch("");
      setSubmittedQuery("");
      setFeedVersion((version) => version + 1);
      setNotice("Listing created! It is now visible in Home and My Listings.");
    }
    setEditingId(null);
    setSelectedId(null);
    setTab("My Listings");
  }

  /** PATCH /listings/:id/status (endpoint 9). */
  async function markSold(id: string) {
    setNotice("");
    setErrorNotice("");
    try {
      const updated = await api.markSold(id);
      setMine((previous) =>
        previous.map((item) => (item.id === updated.id ? updated : item)),
      );
      setFeed((previous) => previous.filter((item) => item.id !== updated.id));
      setNotice("Marked as Sold. This listing is no longer in the public feed.");
    } catch (error) {
      if (isApiError(error) && error.code === "ALREADY_SOLD") void loadMine();
      setErrorNotice(
        userMessage(error, "Couldn't mark this listing as sold. Try again."),
      );
    }
  }

  /** DELETE /listings/:id (endpoint 10). An already-deleted listing counts as success. */
  async function deleteListing(id: string) {
    setNotice("");
    setErrorNotice("");
    try {
      await api.deleteListing(id);
      setMine((previous) => previous.filter((item) => item.id !== id));
      setFeed((previous) => previous.filter((item) => item.id !== id));
      setNotice("Listing deleted.");
    } catch (error) {
      setErrorNotice(
        userMessage(error, "Couldn't delete this listing. Try again."),
      );
    }
  }

  /** UC-12: on success the auth gate shows the login screen; on failure the student stays logged in. */
  async function logOut() {
    setLogoutError("");
    setLoggingOut(true);
    const result = await auth.signOut();
    if (result.error) {
      setLogoutError(result.error);
      setLoggingOut(false);
    }
  }

  const showMineLoading = mineStatus === "loading" && mine.length === 0;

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
          {errorNotice ? (
            <View style={ui.notice} accessibilityRole="alert">
              <Text style={ui.error}>{errorNotice}</Text>
            </View>
          ) : null}
          {editing ? (
            <ListingForm
              key={editing.id}
              listing={editing}
              accountEmail={accountEmail}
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
              accountEmail={accountEmail}
              onSave={save}
              onCancel={() => goTab("Home")}
            />
          ) : tab === "My Listings" ? (
            showMineLoading || (mineStatus === "error" && mine.length === 0) ? (
              <>
                <Text style={styles.headline}>My Listings</Text>
                <Text style={styles.subtitle}>
                  Manage your available and sold items.
                </Text>
                {showMineLoading ? (
                  <Text style={styles.muted}>Loading your listings…</Text>
                ) : (
                  <View style={ui.card}>
                    <Text accessibilityRole="alert" style={ui.error}>
                      {mineError}
                    </Text>
                    <Action label="Try again" onPress={() => void loadMine()} />
                  </View>
                )}
              </>
            ) : (
              <MyListings
                listings={mine}
                onView={(item) => {
                  setNotice("");
                  setErrorNotice("");
                  setSelectedId(item.id);
                }}
                onEdit={(item) => {
                  setNotice("");
                  setErrorNotice("");
                  setEditingId(item.id);
                }}
                onCreate={() => goTab("Create")}
                onSold={(id) => void markSold(id)}
                onDelete={(id) => void deleteListing(id)}
              />
            )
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
                    {/* Tapping the existing icon submits the search (FL-2); it looks the same. */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Search"
                      hitSlop={8}
                      onPress={submitSearch}
                    >
                      <Ionicons name="search-outline" size={20} color="#777" />
                    </Pressable>
                    <TextInput
                      style={styles.searchInput}
                      accessibilityLabel="Search listings"
                      placeholder="Search books, dorm essentials & more"
                      placeholderTextColor="#969696"
                      value={search}
                      onChangeText={setSearch}
                      onSubmitEditing={submitSearch}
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
                    <Text style={styles.count}>{feed.length} items</Text>
                  </View>
                  {feedStatus === "error" ? (
                    <View style={styles.empty}>
                      <Ionicons
                        name="cloud-offline-outline"
                        size={34}
                        color="#aaa"
                      />
                      <Text style={styles.emptyText}>
                        Couldn&apos;t load listings
                      </Text>
                      <Text style={styles.muted}>{feedError}</Text>
                      <Action
                        label="Try again"
                        secondary
                        onPress={() => setFeedVersion((version) => version + 1)}
                      />
                    </View>
                  ) : feed.length === 0 ? (
                    <View style={styles.empty}>
                      <Ionicons name="bag-outline" size={34} color="#aaa" />
                      {feedStatus === "loading" ? (
                        <Text style={styles.muted}>Loading listings…</Text>
                      ) : (
                        <>
                          <Text style={styles.emptyText}>No listings found</Text>
                          <Text style={styles.muted}>
                            Try another search or category.
                          </Text>
                        </>
                      )}
                    </View>
                  ) : (
                    <View style={styles.grid}>
                      {feed.map((item) => (
                        <ListingCard
                          key={item.id}
                          listing={item}
                          onPress={() => setSelectedId(item.id)}
                        />
                      ))}
                    </View>
                  )}
                </>
              ) : suggestedStatus === "ready" && suggested?.items.length ? (
                <>
                  <View style={styles.sectionRow}>
                    <Text style={styles.sectionTitle}>Suggested for You</Text>
                    <Text style={styles.count}>
                      {suggested.items.length} items
                    </Text>
                  </View>
                  <View style={styles.grid}>
                    {suggested.items.map((item) => (
                      <ListingCard
                        key={item.id}
                        listing={item}
                        onPress={() => setSelectedId(item.id)}
                      />
                    ))}
                  </View>
                </>
              ) : (
                <View style={styles.infoCard}>
                  <Ionicons name="sparkles-outline" size={32} color="#D49A00" />
                  <Text style={styles.cardHeading}>Suggested for You</Text>
                  {suggestedStatus === "error" ? (
                    <>
                      <Text accessibilityRole="alert" style={ui.error}>
                        {suggestedError}
                      </Text>
                      <View style={{ marginTop: 12 }}>
                        <Action
                          label="Try again"
                          secondary
                          onPress={() => void loadSuggested()}
                        />
                      </View>
                    </>
                  ) : (
                    <Text style={styles.muted}>
                      {suggestedStatus === "ready"
                        ? (suggested?.message ??
                          "No suggestions match your recent searches yet.")
                        : "Finding suggestions…"}
                    </Text>
                  )}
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
                {auth.status === "signedIn" ? (
                  <Text style={styles.placeholderText}>
                    Signed in as {auth.user?.email}
                  </Text>
                ) : (
                  <Text style={styles.placeholderText}>
                    You are using a mock student account. Add the Supabase
                    settings to frontend/.env to sign in with Towson.
                  </Text>
                )}
              </View>
              {auth.status === "signedIn" ? (
                <View style={{ gap: 10 }}>
                  {logoutError ? (
                    <Text accessibilityRole="alert" style={ui.error}>
                      {logoutError}
                    </Text>
                  ) : null}
                  <Action
                    secondary
                    label={loggingOut ? "Logging out…" : "Log out"}
                    disabled={loggingOut}
                    onPress={() => void logOut()}
                  />
                </View>
              ) : null}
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
