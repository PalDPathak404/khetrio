import { useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  COUNTRY_DIAL_CODES,
  type CountryDialCodeOption,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';

interface CountryCodePhoneInputProps {
  dialCode: string;
  onDialCodeChange: (code: string) => void;
  nationalNumber: string;
  onNationalNumberChange: (digits: string) => void;
  placeholder?: string;
  disabled?: boolean;
  modalTitle?: string;
}

export function CountryCodePhoneInput({
  dialCode,
  onDialCodeChange,
  nationalNumber,
  onNationalNumberChange,
  placeholder = '98765 43210',
  disabled = false,
  modalTitle = 'Select Country Code',
}: CountryCodePhoneInputProps) {
  const [open, setOpen] = useState(false);

  const selected: CountryDialCodeOption =
    COUNTRY_DIAL_CODES.find((c) => c.code === dialCode) ?? COUNTRY_DIAL_CODES[0];

  return (
    <View>
      <View style={[styles.row, disabled && styles.rowDisabled]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={modalTitle}
          disabled={disabled}
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.codeBtn,
            pressed && !disabled && styles.codeBtnPressed,
          ]}
        >
          <Text style={styles.flag}>{selected.flag}</Text>
          <Text style={styles.codeText}>{selected.code}</Text>
          {!disabled && (
            <Ionicons name="chevron-down" size={16} color={colors.sage600} />
          )}
        </Pressable>

        <View style={styles.divider} />

        <TextInput
          value={nationalNumber}
          onChangeText={(txt) => onNationalNumberChange(txt.replace(/[^\d\s]/g, ''))}
          placeholder={placeholder}
          placeholderTextColor={colors.sage600}
          keyboardType="phone-pad"
          editable={!disabled}
          style={[styles.input, disabled && styles.inputDisabled]}
        />
      </View>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{modalTitle}</Text>
              <Pressable
                onPress={() => setOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={10}
              >
                <Ionicons name="close" size={24} color={colors.forest900} />
              </Pressable>
            </View>

            <FlatList
              data={COUNTRY_DIAL_CODES}
              keyExtractor={(item) => item.code}
              renderItem={({ item }) => {
                const active = item.code === dialCode;
                return (
                  <Pressable
                    onPress={() => {
                      onDialCodeChange(item.code);
                      setOpen(false);
                    }}
                    style={[styles.optionRow, active && styles.optionRowActive]}
                  >
                    <Text style={styles.optionFlag}>{item.flag}</Text>
                    <Text style={[styles.optionCountry, active && styles.optionCountryActive]}>
                      {item.country}
                    </Text>
                    <Text style={[styles.optionCode, active && styles.optionCodeActive]}>
                      {item.code}
                    </Text>
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.ivory50,
    overflow: 'hidden',
  },
  rowDisabled: {
    backgroundColor: '#EFECE3',
    borderColor: colors.sage200,
  },
  codeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 48,
    justifyContent: 'center',
  },
  codeBtnPressed: {
    backgroundColor: colors.ivory100,
  },
  flag: {
    fontSize: 17,
  },
  codeText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.forest900,
  },
  divider: {
    width: 1,
    height: 26,
    backgroundColor: colors.sage200,
  },
  input: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.ink900,
  },
  inputDisabled: {
    color: colors.sage600,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 40, 28, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.ivory50,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '65%',
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.sage200,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.forest900,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#ECE9DF',
  },
  optionRowActive: {
    backgroundColor: '#EAF3EC',
  },
  optionFlag: {
    fontSize: 20,
  },
  optionCountry: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: colors.ink900,
  },
  optionCountryActive: {
    fontWeight: '700',
    color: colors.forest900,
  },
  optionCode: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.sage600,
  },
  optionCodeActive: {
    color: colors.forest900,
  },
});
