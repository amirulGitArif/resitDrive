import { NavigationProp, RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { NitroImage } from 'react-native-nitro-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../../app/navigation/types';
import { Button } from '../../../components/Button';
import { DatePickerModal } from '../../../components/DatePickerModal';
import { FlowHeader } from '../../../components/FlowHeader';
import { FormField, inputStyle } from '../../../components/FormField';
import { EmptyState } from '../../../components/StateViews';
import { CategoryRepository } from '../../../database/repositories';
import { useCaptureStore } from '../../../store/captureStore';
import { colors, radius, spacing, typography } from '../../../theme';
import type { Category } from '../../../types';
import { isValidAmountInput, parseAmount } from '../../../utils/amount';
import { formatDisplayDate, getCurrentTaxYear, taxYearFromDate, toISODate } from '../../../utils/date';
import { saveReceipt } from '../capture/captureService';
import { CategoryChips } from '../components/CategoryChips';

interface FormValues {
  merchantName: string;
  receiptDate: string;
  amount: string;
  categoryId: string | null;
  taxYear: string;
  notes: string;
}

export function ReceiptFormScreen() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ReceiptForm'>>();
  const insets = useSafeAreaInsets();
  const items = useCaptureStore(s => s.items);
  const removeItem = useCaptureStore(s => s.removeItem);
  const item = items.find(i => i.id === params.itemId);

  const [categories, setCategories] = useState<Category[]>([]);
  const [dateOpen, setDateOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const taxYearTouched = useRef(false);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      merchantName: '',
      receiptDate: toISODate(),
      amount: '',
      categoryId: null,
      taxYear: String(getCurrentTaxYear()),
      notes: '',
    },
    mode: 'onTouched',
  });

  useEffect(() => {
    CategoryRepository.getAll().then(setCategories).catch(() => setSaveError('Could not load categories.'));
  }, []);

  if (!item) {
    return (
      <View style={styles.missing}>
        <EmptyState title="Photo not found" message="This photo is no longer available." actionLabel="Go back" onAction={() => navigation.goBack()} />
      </View>
    );
  }

  const onSubmit = handleSubmit(async values => {
    setSaveError(null);
    try {
      await saveReceipt(item, {
        merchantName: values.merchantName.trim() || null,
        receiptDate: values.receiptDate,
        amount: parseAmount(values.amount),
        categoryId: values.categoryId as string,
        taxYear: parseInt(values.taxYear, 10),
        notes: values.notes.trim() || null,
      });
      const remaining = items.filter(i => i.id !== item.id);
      // Navigate first, then drop the item, so this screen never flashes "not found".
      if (remaining.length > 0) {
        navigation.reset({
          index: 2,
          routes: [{ name: 'Main' }, { name: 'Camera' }, { name: 'Review', params: { itemId: remaining[0].id } }],
        });
      } else {
        navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'Receipts' } }] });
      }
      removeItem(item.id);
    } catch {
      setSaveError('Could not save this receipt. Please try again.');
    }
  });

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlowHeader
        title="Receipt details"
        subtitle={items.length > 1 ? `${items.length} receipts to go` : undefined}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.preview}>
          <NitroImage key={item.path} image={{ filePath: item.path }} style={styles.thumb} />
          <Text style={styles.previewText}>
            Receipt image attached. It is saved on this phone first and uploaded to your Google Drive when connected.
          </Text>
        </View>

        <FormField label="Merchant name" error={errors.merchantName?.message}>
          <Controller
            control={control}
            name="merchantName"
            render={({ field: { value, onChange, onBlur } }) => (
              <TextInput
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="e.g. KPJ Healthcare"
                placeholderTextColor={colors.textSecondary}
                style={inputStyle}
                maxLength={80}
                accessibilityLabel="Merchant name"
              />
            )}
          />
        </FormField>

        <FormField label="Receipt date" required error={errors.receiptDate?.message}>
          <Controller
            control={control}
            name="receiptDate"
            rules={{ required: 'Choose the receipt date' }}
            render={({ field: { value, onChange } }) => (
              <>
                <Pressable onPress={() => setDateOpen(true)} style={[inputStyle, styles.dateBtn]} accessibilityRole="button" accessibilityLabel="Receipt date">
                  <Text style={styles.dateText}>{formatDisplayDate(value)}</Text>
                  <Text style={styles.chevron}>▾</Text>
                </Pressable>
                <DatePickerModal
                  visible={dateOpen}
                  value={value}
                  onCancel={() => setDateOpen(false)}
                  onConfirm={iso => {
                    onChange(iso);
                    if (!taxYearTouched.current) {
                      setValue('taxYear', String(taxYearFromDate(iso)));
                    }
                    setDateOpen(false);
                  }}
                />
              </>
            )}
          />
        </FormField>

        <FormField label="Amount (RM)" error={errors.amount?.message} hint="Optional. Example: 250.00">
          <Controller
            control={control}
            name="amount"
            rules={{ validate: v => isValidAmountInput(v) || 'Enter a valid amount, e.g. 250.00' }}
            render={({ field: { value, onChange, onBlur } }) => (
              <View style={styles.amountRow}>
                <Text style={styles.prefix}>RM</Text>
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={colors.textSecondary}
                  style={[inputStyle, styles.amountInput]}
                  maxLength={13}
                  accessibilityLabel="Amount in ringgit"
                />
              </View>
            )}
          />
        </FormField>

        <FormField label="Category" required error={errors.categoryId?.message}>
          <Controller
            control={control}
            name="categoryId"
            rules={{ validate: v => !!v || 'Choose a category' }}
            render={({ field: { value, onChange } }) => (
              <CategoryChips categories={categories} selectedId={value} onSelect={onChange} />
            )}
          />
        </FormField>

        <FormField
          label="Tax year"
          required
          error={errors.taxYear?.message}
          hint="Set from the receipt date. Edit it if the expense belongs to another year.">
          <Controller
            control={control}
            name="taxYear"
            rules={{
              validate: v => {
                const n = parseInt(v, 10);
                return /^\d{4}$/.test(v) && n >= 2000 && n <= getCurrentTaxYear() + 1
                  ? true
                  : `Enter a year between 2000 and ${getCurrentTaxYear() + 1}`;
              },
            }}
            render={({ field: { value, onChange, onBlur } }) => (
              <TextInput
                value={value}
                onChangeText={t => {
                  taxYearTouched.current = true;
                  onChange(t.replace(/\D/g, ''));
                }}
                onBlur={onBlur}
                keyboardType="number-pad"
                maxLength={4}
                style={inputStyle}
                accessibilityLabel="Tax year"
              />
            )}
          />
        </FormField>

        <FormField label="Notes" error={errors.notes?.message}>
          <Controller
            control={control}
            name="notes"
            render={({ field: { value, onChange, onBlur } }) => (
              <TextInput
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="Optional"
                placeholderTextColor={colors.textSecondary}
                style={[inputStyle, styles.notes]}
                multiline
                maxLength={500}
                accessibilityLabel="Notes"
              />
            )}
          />
        </FormField>

        {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}

        <Button title="Save receipt" onPress={onSubmit} loading={isSubmitting} />
        <Text style={styles.note}>
          Saving records the receipt only. Whether it qualifies for LHDN tax relief depends on the Year of Assessment.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  missing: { flex: 1, backgroundColor: colors.background, justifyContent: 'center' },
  content: { padding: spacing.lg },
  preview: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xl },
  thumb: { width: 72, height: 96, borderRadius: radius.sm, backgroundColor: colors.border },
  previewText: { ...typography.caption, color: colors.textSecondary, flex: 1 },
  dateBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateText: { ...typography.body, color: colors.text },
  chevron: { color: colors.textSecondary },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  prefix: { ...typography.bodyStrong, color: colors.textSecondary },
  amountInput: { flex: 1 },
  notes: { minHeight: 88, textAlignVertical: 'top' },
  saveError: { ...typography.body, color: colors.danger, marginBottom: spacing.md, textAlign: 'center' },
  note: { ...typography.caption, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.lg },
});
