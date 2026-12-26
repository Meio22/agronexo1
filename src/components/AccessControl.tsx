import React from 'react';
import { useUserProfile } from '@/hooks/useUserProfile';

interface AccessControlProps {
  children: React.ReactNode;
  requiredRole?: 'admin' | 'user';
  fallback?: React.ReactNode;
}

const AccessControl = ({ children, requiredRole = 'user', fallback = null }: AccessControlProps) => {
  const { hasAccess } = useUserProfile();

  if (!hasAccess(requiredRole)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};

export default AccessControl;