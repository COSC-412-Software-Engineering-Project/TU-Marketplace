import { useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CATEGORIES, CONDITIONS, LOCATIONS, Listing, ListingDraft, ListingInput, FormErrors, parseDraft, toDraft, validateDraft } from './model';
import { Action, ListingPhoto, ui } from './ui';
import { styles } from './styles';
import { isApiError, userMessage } from '../api/errors';

function Dropdown<T extends string>({ label, options, value, onChange, error }: {
  label: string; options: readonly T[]; value: T | ''; onChange: (value: T) => void; error?: string;
}) {
  const [open, setOpen] = useState(false);
  return <View style={ui.field}>
    <Text style={ui.label}>{label} *</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || 'Select'}`} accessibilityState={{ expanded: open }}
      onPress={() => { Keyboard.dismiss(); setOpen(true); }} style={ui.input}>
      <Text style={{ color: value ? '#191919' : '#777' }}>{value || 'Select an option'} ▾</Text>
    </Pressable>
    {error && <Text style={ui.error}>{error}</Text>}
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 24 }}>
        <View accessibilityViewIsModal style={[ui.card, { maxHeight: '85%' }]}>
          <Text style={styles.cardHeading}>{label}</Text>
          <ScrollView>{options.map(option => <Pressable accessibilityRole="button" accessibilityState={{ selected: value === option }}
            key={option} onPress={() => { onChange(option); setOpen(false); }}
            style={{ padding: 15, borderRadius: 8, backgroundColor: value === option ? '#fff4ce' : '#fff' }}>
            <Text>{option}{value === option ? ' ✓' : ''}</Text>
          </Pressable>)}</ScrollView>
          <Action secondary label="Cancel" onPress={() => setOpen(false)} />
        </View>
      </View>
    </Modal>
  </View>;
}

function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return <View style={ui.field}>
    <Text style={ui.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor="#888" {...props}
      style={[ui.input, props.multiline && { minHeight: 110, textAlignVertical: 'top' }]} />
    {error && <Text style={ui.error}>{error}</Text>}
  </View>;
}

export function ListingForm({ listing, onSave, onCancel }: {
  listing?: Listing; onSave: (input: ListingInput) => Promise<void> | void; onCancel: () => void;
}) {
  const [draft, setDraft] = useState(() => toDraft(listing));
  const [errors, setErrors] = useState<FormErrors>({});
  const [photoError, setPhotoError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const saving = useRef(false);
  function update<K extends keyof ListingDraft>(field: K, value: ListingDraft[K]) {
    setDraft(previous => ({ ...previous, [field]: value }));
    setErrors(previous => ({ ...previous, [field]: undefined }));
  }
  async function addPhotos() {
    setPhotoError('');
    try {
      // Invoke directly from the press event, including on web. The system photo
      // picker provides selected-file access without broad library permission.
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.85 });
      if (!result.canceled) {
        setDraft(previous => ({ ...previous, images: [...new Set([...previous.images, ...result.assets.map(asset => asset.uri)])] }));
        setErrors(previous => ({ ...previous, images: undefined }));
      }
    } catch {
      setPhotoError('Unable to open your photos. Check photo access in device settings and try again.');
    }
  }
  function removePhoto(index: number) {
    if (draft.images.length <= 1) { setPhotoError('Keep at least one photo. Add a replacement before removing this one.'); return; }
    setPhotoError('');
    update('images', draft.images.filter((_, position) => position !== index));
  }
  async function submit() {
    if (saving.current) return;
    Keyboard.dismiss();
    const nextErrors = validateDraft(draft);
    setErrors(nextErrors);
    setSubmitted(true);
    setSaveError('');
    const input = parseDraft(draft);
    if (!input) return;
    saving.current = true;
    setIsSaving(true);
    try {
      await onSave(input); // on success the parent closes this form
    } catch (error) {
      // Unlock so the student can fix the problem and try again.
      saving.current = false;
      setIsSaving(false);
      if (isApiError(error) && error.fields) setErrors(error.fields);
      else setSaveError(userMessage(error, 'Could not save your listing. Try again.'));
    }
  }
  return <>
    <Text style={styles.headline}>{listing ? 'Edit Listing' : 'Create Listing'}</Text>
    <Text style={styles.subtitle}>Required fields are marked *. Add an email or phone number so buyers can reach you.</Text>
    <Field label="Title *" value={draft.title} onChangeText={value => update('title', value)} error={errors.title} />
    <Field label="Description *" multiline value={draft.description} onChangeText={value => update('description', value)} error={errors.description} />
    <Field label="Price ($) *" keyboardType="decimal-pad" value={draft.price} onChangeText={value => update('price', value)} error={errors.price} placeholder="0.00" />
    <Dropdown label="Category" options={CATEGORIES} value={draft.category} onChange={value => update('category', value)} error={errors.category} />
    <Dropdown label="Condition" options={CONDITIONS} value={draft.condition} onChange={value => update('condition', value)} error={errors.condition} />
    <View style={ui.field}>
      <Text style={ui.label}>Photos *</Text>
      <Text style={ui.hint}>The first photo is your cover. Keep at least one photo.</Text>
      <ScrollView horizontal contentContainerStyle={{ gap: 12 }}>
        {draft.images.map((uri, index) => <View key={`${uri}-${index}`} style={{ width: 110, gap: 6 }}>
          <ListingPhoto uri={uri} label={`Selected photo ${index + 1}`} style={{ width: 110, height: 100, borderRadius: 10 }} />
          <Text style={ui.hint}>{index === 0 ? 'Cover photo' : `Photo ${index + 1}`}</Text>
          <Action secondary label={`Remove photo ${index + 1}`} onPress={() => removePhoto(index)} />
        </View>)}
      </ScrollView>
      <Action secondary label="Add photos" onPress={() => void addPhotos()} />
      {(photoError || errors.images) ? <Text accessibilityRole="alert" style={ui.error}>{photoError || errors.images}</Text> : null}
    </View>
    <Dropdown label="Preferred Meetup Location" options={LOCATIONS} value={draft.preferredMeetupLocation}
      onChange={value => update('preferredMeetupLocation', value)} error={errors.preferredMeetupLocation} />
    <Text style={[ui.hint, { marginBottom: 18 }]}>This is a preference, not a scheduled meetup. Buyers can arrange a different location directly with you.</Text>
    <Field label="Contact email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
      value={draft.contactEmail ?? ''} onChangeText={value => update('contactEmail', value)} error={errors.contactEmail} />
    <Field label="Contact phone" keyboardType="phone-pad" value={draft.contactPhone ?? ''}
      onChangeText={value => update('contactPhone', value)} error={errors.contactPhone} />
    <Text style={[ui.hint, { marginBottom: 18 }]}>Your provided contact details appear on the listing details page.</Text>
    {submitted && Object.values(errors).some(Boolean) && <View accessibilityRole="alert" style={ui.notice}>
      <Text style={ui.error}>Please fix the following before saving:</Text>
      {Object.entries(errors).filter(([, value]) => value).map(([field, value]) => <Text key={field} style={ui.error}>• {value}</Text>)}
    </View>}
    {saveError ? <Text accessibilityRole="alert" style={[ui.error, { marginBottom: 12 }]}>{saveError}</Text> : null}
    <View style={{ gap: 10 }}>
      <Action label={isSaving ? 'Saving…' : listing ? 'Save Changes' : 'Create Listing'} disabled={isSaving} onPress={() => void submit()} />
      <Action secondary label="Cancel" onPress={onCancel} />
    </View>
  </>;
}
