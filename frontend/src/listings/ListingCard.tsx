import { Pressable, Text, View } from 'react-native';
import { Listing } from './model';
import { styles } from './styles';
import { ListingPhoto } from './ui';

export function ListingCard({ listing, onPress }: { listing: Listing; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`View ${listing.title}`} style={styles.product} onPress={onPress}>
    <ListingPhoto uri={listing.images[0]} label={listing.title} style={styles.productImage} />
    <View style={styles.productBody}>
      <Text style={styles.productPrice}>${listing.price.toFixed(2)}</Text>
      <Text style={styles.productTitle} numberOfLines={2}>{listing.title}</Text>
      <Text style={styles.productMeta}>{listing.condition} · {listing.category}</Text>
      <Text style={styles.productMeta}>{listing.preferredMeetupLocation}</Text>
    </View>
  </Pressable>;
}
