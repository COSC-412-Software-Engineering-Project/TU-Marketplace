import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Listing } from './model';
import { styles } from './styles';
import { Action, ListingPhoto, ui } from './ui';

export function ListingDetails({ listing, onBack }: { listing: Listing; onBack: () => void }) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const [contactError, setContactError] = useState('');
  async function contact(url: string) {
    setContactError('');
    try { await Linking.openURL(url); }
    catch { setContactError('Unable to open an app for this contact method. Use the contact details shown below.'); }
  }
  return <>
    <Action label="Back to listings" secondary onPress={onBack} />
    <View style={{ marginTop: 16 }}>
      <ListingPhoto uri={listing.images[photoIndex] ?? listing.images[0]} label={`${listing.title}, photo ${photoIndex + 1}`} style={styles.detailImage} />
      <Text style={[ui.hint, { marginVertical: 8 }]}>Photo {photoIndex + 1} of {listing.images.length}</Text>
      {listing.images.length > 1 && <ScrollView horizontal contentContainerStyle={{ gap: 10 }}>
        {listing.images.map((uri, index) => <Pressable key={`${uri}-${index}`} accessibilityRole="button"
          accessibilityLabel={`Show photo ${index + 1}`} accessibilityState={{ selected: index === photoIndex }}
          onPress={() => setPhotoIndex(index)} style={{ borderWidth: 2, borderColor: index === photoIndex ? '#F5BE32' : 'transparent', borderRadius: 10 }}>
          <ListingPhoto uri={uri} label={`Photo ${index + 1}`} style={{ width: 72, height: 72, borderRadius: 8 }} />
        </Pressable>)}
      </ScrollView>}
    </View>
    <View style={styles.detailRow}>
      <Text style={styles.detailPrice}>${listing.price.toFixed(2)}</Text>
      <Text style={styles.available}>{listing.status}</Text>
    </View>
    <Text style={styles.detailTitle}>{listing.title}</Text>
    <Text style={styles.muted}>{listing.condition} · {listing.category}</Text>
    <View style={styles.infoCard}><Text style={styles.overline}>DESCRIPTION</Text><Text style={styles.description}>{listing.description}</Text></View>
    <View style={styles.infoCard}>
      <Text style={styles.cardHeading}>Preferred Meetup Location</Text>
      <Text style={styles.description}>{listing.preferredMeetupLocation}</Text>
      <Text style={styles.muted}>This is the seller&apos;s preferred location. You can arrange a different meeting place directly with the seller.</Text>
    </View>
    <View style={[styles.infoCard, { gap: 12 }]}>
      <Text style={styles.cardHeading}>Contact Seller</Text>
      {listing.id.startsWith('demo-') && <Text style={ui.hint}>Sample listing with fictional contact details.</Text>}
      {contactError ? <Text accessibilityRole="alert" style={ui.error}>{contactError}</Text> : null}
      {listing.contactEmail && <Action label={`Email: ${listing.contactEmail}`} secondary onPress={() => void contact(`mailto:${encodeURIComponent(listing.contactEmail!)}`)} />}
      {listing.contactPhone && <Action label={`Call: ${listing.contactPhone}`} secondary onPress={() => void contact(`tel:${listing.contactPhone!.replace(/[^\d+]/g, '')}`)} />}
    </View>
  </>;
}
