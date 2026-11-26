import { useState } from 'react';
import { Text, View } from 'react-native';
import { Listing } from './model';
import { styles } from './styles';
import { Action, ListingPhoto, ui } from './ui';

export function MyListings({ listings, onEdit, onSold, onDelete, onView, onCreate }: {
  listings: Listing[]; onEdit: (listing: Listing) => void; onSold: (id: string) => void;
  onDelete: (id: string) => void; onView: (listing: Listing) => void; onCreate: () => void;
}) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  return <>
    <Text style={styles.headline}>My Listings</Text>
    <Text style={styles.subtitle}>Manage your available and sold items.</Text>
    {!listings.length && <View style={ui.card}><Text>No listings yet.</Text><Action label="Create your first listing" onPress={onCreate} /></View>}
    {listings.map(listing => <View style={ui.card} key={listing.id}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <ListingPhoto uri={listing.images[0]} label={listing.title} style={{ width: 80, height: 80, borderRadius: 10 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.cardHeading}>{listing.title}</Text>
          <Text style={styles.productPrice}>${listing.price.toFixed(2)}</Text>
          <Text style={ui.hint}>{listing.status} · {listing.category}</Text>
        </View>
      </View>
      <Action secondary label="View Details" onPress={() => onView(listing)} />
      <Action label="Edit Listing" onPress={() => onEdit(listing)} />
      {listing.status === 'Available' && <Action secondary label="Mark as Sold" onPress={() => onSold(listing.id)} />}
      {deletingId === listing.id ? <View style={{ gap: 10 }}>
        <Text accessibilityRole="alert">Delete “{listing.title}”? This cannot be undone.</Text>
        <Action danger secondary label="Confirm Delete" onPress={() => { onDelete(listing.id); setDeletingId(null); }} />
        <Action secondary label="Keep Listing" onPress={() => setDeletingId(null)} />
      </View> : <Action danger secondary label="Delete Listing" onPress={() => setDeletingId(listing.id)} />}
    </View>)}
  </>;
}
