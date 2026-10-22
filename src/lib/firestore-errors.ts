import { auth } from './firebase';
import { useUIStore } from '../store/useUIStore';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: any, operationType: OperationType, path: string | null, shouldThrow: boolean = true) {
  const code = error?.code;
  const originalMessage = error?.message || String(error);

  let friendlyMessage = originalMessage;

  // Map Firebase error codes to user-friendly messages
  switch (code) {
    case 'permission-denied':
      friendlyMessage = `Authorization Failure: You do not have sufficient permissions to ${operationType} at "${path || 'this location'}". Please verify your access rights.`;
      break;
    case 'unauthenticated':
      friendlyMessage = `Authentication Required: You must be logged in to perform this ${operationType} operation.`;
      break;
    case 'not-found':
      friendlyMessage = `Resource Missing: The document at "${path || 'the specified path'}" could not be found during the ${operationType} operation.`;
      break;
    case 'already-exists':
      friendlyMessage = `Data Conflict: A document already exists at "${path || 'the specified path'}" and cannot be overwritten.`;
      break;
    case 'deadline-exceeded':
      friendlyMessage = `Timeout Error: The ${operationType} operation exceeded the allowed time limit. Please check your network connection.`;
      break;
    case 'resource-exhausted':
      friendlyMessage = `Quota Exceeded: The application has reached its Firestore usage limits. Please try again later.`;
      break;
    case 'failed-precondition':
      friendlyMessage = `System Precondition Failed: The ${operationType} operation failed, likely due to a missing index or an invalid state.`;
      break;
    case 'unavailable':
      friendlyMessage = `Service Unavailable: The Firestore service is currently unreachable. Please check your internet connection.`;
      break;
    default:
      friendlyMessage = `${operationType.toUpperCase()} Error: ${originalMessage}`;
  }

  const errInfo: FirestoreErrorInfo = {
    error: friendlyMessage,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  
  console.error('[Firestore Error Details]:', JSON.stringify(errInfo, null, 2));
  
  // Trigger UI Notification
  useUIStore.getState().addToast(friendlyMessage, 'error');
  
  // Re-throw as JSON string to satisfy diagnostic requirements
  if (shouldThrow) {
    throw new Error(JSON.stringify(errInfo));
  }
}
