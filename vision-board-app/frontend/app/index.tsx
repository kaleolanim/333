import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Alert,
  RefreshControl,
  Dimensions,
  ActivityIndicator,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { colors, spacing, typography, borderRadius } from '../constants/theme';
import { format, parseISO, isBefore } from 'date-fns';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const { width, height } = Dimensions.get('window');

interface Quote {
  id: string;
  text: string;
  author: string;
  source: string;
}

interface Goal {
  id: string;
  title: string;
  description: string;
  deadline: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

interface VisionImage {
  id: string;
  image_data: string;
  title: string;
  created_at: string;
}

type GoalStatus = 'Not Started' | 'In Progress' | 'Done';

const STATUS_OPTIONS: GoalStatus[] = ['Not Started', 'In Progress', 'Done'];

export default function Index() {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [visionImages, setVisionImages] = useState<VisionImage[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const scrollViewRef = useRef<ScrollView>(null);
  
  // Modal states
  const [goalModalVisible, setGoalModalVisible] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [uploading, setUploading] = useState(false);
  
  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [status, setStatus] = useState<GoalStatus>('Not Started');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
    requestPermissions();
  }, []);

  const requestPermissions = async () => {
    await ImagePicker.requestMediaLibraryPermissionsAsync();
  };

  const loadData = async () => {
    try {
      setLoading(true);
      await Promise.all([fetchQuote(), fetchGoals(), fetchVisionImages()]);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchQuote = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/quotes/today`);
      if (response.ok) {
        const data = await response.json();
        setQuote(data);
      }
    } catch (error) {
      console.error('Error fetching quote:', error);
    }
  };

  const fetchGoals = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/goals`);
      if (response.ok) {
        const data = await response.json();
        setGoals(data);
      }
    } catch (error) {
      console.error('Error fetching goals:', error);
    }
  };

  const fetchVisionImages = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/vision`);
      if (response.ok) {
        const data = await response.json();
        setVisionImages(data);
      }
    } catch (error) {
      console.error('Error fetching vision images:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  // Vision Board Functions
  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        uploadImage(result.assets[0].base64);
      }
    } catch (error) {
      console.error('Error picking image:', error);
    }
  };

  const uploadImage = async (base64Data: string) => {
    try {
      setUploading(true);
      const response = await fetch(`${BACKEND_URL}/api/vision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_data: base64Data, title: '' }),
      });
      if (response.ok) {
        await fetchVisionImages();
      }
    } catch (error) {
      console.error('Error uploading image:', error);
    } finally {
      setUploading(false);
    }
  };

  const deleteImage = async (imageId: string) => {
    Alert.alert(
      'Remove Image',
      'Remove this from your board?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(`${BACKEND_URL}/api/vision/${imageId}`, {
                method: 'DELETE',
              });
              if (response.ok) {
                setVisionImages(visionImages.filter((img) => img.id !== imageId));
              }
            } catch (error) {
              console.error('Error deleting image:', error);
            }
          },
        },
      ]
    );
  };

  // Goal Functions
  const openGoalModal = (goal?: Goal) => {
    if (goal) {
      setEditingGoal(goal);
      setTitle(goal.title);
      setDescription(goal.description || '');
      setDeadline(goal.deadline || '');
      setStatus(goal.status as GoalStatus);
    } else {
      setEditingGoal(null);
      setTitle('');
      setDescription('');
      setDeadline('');
      setStatus('Not Started');
    }
    setGoalModalVisible(true);
  };

  const closeGoalModal = () => {
    setGoalModalVisible(false);
    setEditingGoal(null);
    setTitle('');
    setDescription('');
    setDeadline('');
    setStatus('Not Started');
  };

  const saveGoal = async () => {
    if (!title.trim()) {
      Alert.alert('Required', 'Please enter a goal title');
      return;
    }

    try {
      setSaving(true);
      const goalData = {
        title: title.trim(),
        description: description.trim(),
        deadline: deadline.trim() || null,
        status,
      };

      const url = editingGoal
        ? `${BACKEND_URL}/api/goals/${editingGoal.id}`
        : `${BACKEND_URL}/api/goals`;
      
      const method = editingGoal ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(goalData),
      });

      if (response.ok) {
        await fetchGoals();
        closeGoalModal();
      }
    } catch (error) {
      console.error('Error saving goal:', error);
    } finally {
      setSaving(false);
    }
  };

  const deleteGoal = async (goalId: string) => {
    Alert.alert('Delete Goal', 'Remove this goal?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const response = await fetch(`${BACKEND_URL}/api/goals/${goalId}`, {
              method: 'DELETE',
            });
            if (response.ok) {
              setGoals(goals.filter((g) => g.id !== goalId));
            }
          } catch (error) {
            console.error('Error deleting goal:', error);
          }
        },
      },
    ]);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Done': return colors.done;
      case 'In Progress': return colors.inProgress;
      default: return colors.notStarted;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Done': return 'checkmark-circle';
      case 'In Progress': return 'time';
      default: return 'ellipse-outline';
    }
  };

  const isOverdue = (deadline: string | null) => {
    if (!deadline) return false;
    try {
      return isBefore(parseISO(deadline), new Date());
    } catch {
      return false;
    }
  };

  const handleScroll = (event: any) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const page = Math.round(offsetX / width);
    setCurrentPage(page);
  };

  const scrollToPage = (page: number) => {
    scrollViewRef.current?.scrollTo({ x: page * width, animated: true });
    setCurrentPage(page);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.black} />
        </View>
      </SafeAreaView>
    );
  }

  const imageSize = (width - spacing.xl * 2 - spacing.md * 3) / 3;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      
      {/* Daily Quote - Compact */}
      {quote && (
        <View style={styles.quoteSection}>
          <Text style={styles.quoteText}>"{quote.text}"</Text>
          <Text style={styles.quoteAuthor}>{quote.author}</Text>
        </View>
      )}

      {/* Page Indicators */}
      <View style={styles.pageIndicators}>
        <TouchableOpacity onPress={() => scrollToPage(0)}>
          <Text style={[styles.pageLabel, currentPage === 0 && styles.pageLabelActive]}>Board</Text>
        </TouchableOpacity>
        <View style={styles.pageDivider} />
        <TouchableOpacity onPress={() => scrollToPage(1)}>
          <Text style={[styles.pageLabel, currentPage === 1 && styles.pageLabelActive]}>Goals</Text>
        </TouchableOpacity>
      </View>

      {/* Swipeable Content */}
      <ScrollView
        ref={scrollViewRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={styles.horizontalScroll}
      >
        {/* Board Page */}
        <View style={styles.page}>
          <ScrollView
            style={styles.pageScroll}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.black} />
            }
          >
            <View style={styles.pageContent}>
              <View style={styles.sectionHeader}>
                <TouchableOpacity
                  style={styles.addButton}
                  onPress={pickImage}
                  disabled={uploading}
                >
                  <Ionicons name="add" size={24} color={colors.white} />
                </TouchableOpacity>
              </View>
              
              {visionImages.length > 0 ? (
                <View style={styles.visionGrid}>
                  {visionImages.map((image) => (
                    <View key={image.id} style={[styles.visionImageContainer, { width: imageSize, height: imageSize }]}>
                      <Image
                        source={{ uri: `data:image/jpeg;base64,${image.image_data}` }}
                        style={styles.visionImage}
                        resizeMode="cover"
                      />
                      <TouchableOpacity
                        style={styles.imageDeleteButton}
                        onPress={() => deleteImage(image.id)}
                      >
                        <Ionicons name="close-circle" size={24} color="rgba(255,255,255,0.95)" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : (
                <TouchableOpacity style={styles.emptyCard} onPress={pickImage}>
                  <Ionicons name="images-outline" size={48} color={colors.gray400} />
                  <Text style={styles.emptyText}>Add your first image</Text>
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>
        </View>

        {/* Goals Page */}
        <View style={styles.page}>
          <ScrollView
            style={styles.pageScroll}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.black} />
            }
          >
            <View style={styles.pageContent}>
              <View style={styles.sectionHeader}>
                <TouchableOpacity
                  style={styles.addButton}
                  onPress={() => openGoalModal()}
                >
                  <Ionicons name="add" size={24} color={colors.white} />
                </TouchableOpacity>
              </View>
              
              {goals.length > 0 ? (
                <View style={styles.goalsContainer}>
                  {goals.map((goal) => (
                    <Card key={goal.id} style={styles.goalCard}>
                      <TouchableOpacity onPress={() => openGoalModal(goal)}>
                        <View style={styles.goalHeader}>
                          <Ionicons
                            name={getStatusIcon(goal.status)}
                            size={22}
                            color={getStatusColor(goal.status)}
                          />
                          <Text style={styles.goalTitle}>{goal.title}</Text>
                        </View>
                        {goal.description && (
                          <Text style={styles.goalDescription}>{goal.description}</Text>
                        )}
                        <View style={styles.goalFooter}>
                          {goal.deadline && (
                            <View style={styles.deadlineContainer}>
                              <Ionicons
                                name="calendar-outline"
                                size={14}
                                color={isOverdue(goal.deadline) ? colors.error : colors.gray600}
                              />
                              <Text style={[
                                styles.deadlineText,
                                isOverdue(goal.deadline) && styles.overdueText
                              ]}>
                                {format(parseISO(goal.deadline), 'MMM dd, yyyy')}
                              </Text>
                            </View>
                          )}
                          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(goal.status) + '15' }]}>
                            <Text style={[styles.statusText, { color: getStatusColor(goal.status) }]}>
                              {goal.status}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.goalDeleteButton}
                        onPress={() => deleteGoal(goal.id)}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.gray500} />
                      </TouchableOpacity>
                    </Card>
                  ))}
                </View>
              ) : (
                <TouchableOpacity style={styles.emptyCard} onPress={() => openGoalModal()}>
                  <Ionicons name="trophy-outline" size={48} color={colors.gray400} />
                  <Text style={styles.emptyText}>Set your first goal</Text>
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>
        </View>
      </ScrollView>

      {/* Goal Modal */}
      <Modal
        visible={goalModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeGoalModal}
      >
        <SafeAreaView style={styles.modalContainer}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalContent}
          >
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={closeGoalModal} style={styles.closeButton}>
                <Ionicons name="close" size={28} color={colors.black} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>{editingGoal ? 'Edit Goal' : 'New Goal'}</Text>
              <View style={styles.closeButton} />
            </View>

            <ScrollView style={styles.form} showsVerticalScrollIndicator={false}>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Title</Text>
                <TextInput
                  style={styles.input}
                  value={title}
                  onChangeText={setTitle}
                  placeholder="Enter goal title"
                  placeholderTextColor={colors.gray400}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Description</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Add details"
                  placeholderTextColor={colors.gray400}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Deadline</Text>
                <TextInput
                  style={styles.input}
                  value={deadline}
                  onChangeText={setDeadline}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.gray400}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>Status</Text>
                <View style={styles.statusOptions}>
                  {STATUS_OPTIONS.map((option) => (
                    <TouchableOpacity
                      key={option}
                      style={[
                        styles.statusOption,
                        status === option && styles.statusOptionActive,
                      ]}
                      onPress={() => setStatus(option)}
                    >
                      <Text style={[
                        styles.statusOptionText,
                        status === option && styles.statusOptionTextActive
                      ]}>
                        {option}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Button
                title={editingGoal ? 'Update' : 'Create'}
                onPress={saveGoal}
                loading={saving}
                disabled={saving}
              />
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quoteSection: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  quoteText: {
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '400',
    color: colors.black,
    letterSpacing: -0.3,
    marginBottom: spacing.sm,
  },
  quoteAuthor: {
    fontSize: typography.sm,
    color: colors.gray500,
    fontWeight: typography.medium,
  },
  pageIndicators: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.lg,
  },
  pageLabel: {
    fontSize: typography.lg,
    color: colors.gray400,
    fontWeight: typography.medium,
    letterSpacing: -0.2,
  },
  pageLabelActive: {
    color: colors.black,
    fontWeight: typography.bold,
  },
  pageDivider: {
    width: 1,
    height: 16,
    backgroundColor: colors.gray300,
  },
  horizontalScroll: {
    flex: 1,
  },
  page: {
    width: width,
    height: '100%',
  },
  pageScroll: {
    flex: 1,
  },
  pageContent: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.black,
    justifyContent: 'center',
    alignItems: 'center',
  },
  visionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.xs,
  },
  visionImageContainer: {
    margin: spacing.xs,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    backgroundColor: colors.gray100,
  },
  visionImage: {
    width: '100%',
    height: '100%',
  },
  imageDeleteButton: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
  },
  emptyCard: {
    backgroundColor: colors.gray50,
    borderRadius: borderRadius.lg,
    padding: spacing.xxl * 2,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.gray200,
    borderStyle: 'dashed',
    marginTop: spacing.xxl,
  },
  emptyText: {
    fontSize: typography.md,
    color: colors.gray500,
    marginTop: spacing.lg,
    fontWeight: typography.medium,
  },
  goalsContainer: {
    gap: spacing.md,
  },
  goalCard: {
    position: 'relative',
  },
  goalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  goalTitle: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.black,
    marginLeft: spacing.md,
    flex: 1,
    letterSpacing: -0.2,
  },
  goalDescription: {
    fontSize: typography.md,
    color: colors.gray700,
    lineHeight: typography.md * 1.5,
    marginBottom: spacing.md,
    marginLeft: 34,
  },
  goalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginLeft: 34,
  },
  deadlineContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deadlineText: {
    fontSize: typography.sm,
    color: colors.gray600,
    marginLeft: spacing.xs,
  },
  overdueText: {
    color: colors.error,
    fontWeight: typography.medium,
  },
  statusBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
  },
  statusText: {
    fontSize: 11,
    fontWeight: typography.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  goalDeleteButton: {
    position: 'absolute',
    top: spacing.lg,
    right: spacing.lg,
    padding: spacing.xs,
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: colors.white,
  },
  modalContent: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
  },
  closeButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
  },
  form: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  formGroup: {
    marginBottom: spacing.xl,
  },
  label: {
    fontSize: typography.md,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.sm,
    letterSpacing: -0.2,
  },
  input: {
    backgroundColor: colors.gray50,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    fontSize: typography.md,
    color: colors.black,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  textArea: {
    minHeight: 120,
    paddingTop: spacing.lg,
  },
  statusOptions: {
    gap: spacing.md,
  },
  statusOption: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    backgroundColor: colors.gray50,
    borderWidth: 2,
    borderColor: colors.gray200,
  },
  statusOptionActive: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  statusOptionText: {
    fontSize: typography.md,
    fontWeight: typography.medium,
    color: colors.gray700,
    textAlign: 'center',
  },
  statusOptionTextActive: {
    color: colors.white,
  },
  modalFooter: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.gray200,
  },
});
