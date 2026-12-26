
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Shield, CheckCircle, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';

interface SecurityAlert {
  id: string;
  type: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  timestamp: string;
  resolved: boolean;
  actionRequired: boolean;
}

export function SecurityAlerts() {
  const { data: alerts, isLoading } = useQuery({
    queryKey: ['security-alerts'],
    queryFn: async () => {
      // This is a placeholder - in a real implementation, you'd have a security monitoring system
      const mockAlerts: SecurityAlert[] = [
        {
          id: '1',
          type: 'info',
          title: 'RLS Policies Updated',
          description: 'Row Level Security policies have been successfully updated for all tables.',
          timestamp: new Date().toISOString(),
          resolved: true,
          actionRequired: false
        },
        {
          id: '2',
          type: 'info',
          title: 'Foreign Key Constraints Added',
          description: 'Database integrity has been improved with proper foreign key relationships.',
          timestamp: new Date(Date.now() - 3600000).toISOString(),
          resolved: true,
          actionRequired: false
        },
        {
          id: '3',
          type: 'info',
          title: 'Database Functions Secured',
          description: 'All database functions now use proper security definer settings.',
          timestamp: new Date(Date.now() - 7200000).toISOString(),
          resolved: true,
          actionRequired: false
        }
      ];

      return mockAlerts.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    },
    refetchInterval: 30000
  });

  const getAlertIcon = (type: string) => {
    switch (type) {
      case 'critical': return <AlertTriangle className="h-4 w-4 text-red-500" />;
      case 'warning': return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      case 'info': return <CheckCircle className="h-4 w-4 text-blue-500" />;
      default: return <Shield className="h-4 w-4 text-gray-500" />;
    }
  };

  const getAlertColor = (type: string) => {
    switch (type) {
      case 'critical': return 'border-red-200 bg-red-50';
      case 'warning': return 'border-yellow-200 bg-yellow-50';
      case 'info': return 'border-blue-200 bg-blue-50';
      default: return 'border-gray-200 bg-gray-50';
    }
  };

  const getBadgeVariant = (type: string) => {
    switch (type) {
      case 'critical': return 'destructive';
      case 'warning': return 'default';
      case 'info': return 'secondary';
      default: return 'outline';
    }
  };

  const unresolvedAlerts = alerts?.filter(alert => !alert.resolved) || [];
  const resolvedAlerts = alerts?.filter(alert => alert.resolved) || [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Security Alerts
          </CardTitle>
          <CardDescription>
            Monitor security events and system notifications
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8">Loading security alerts...</div>
          ) : (
            <div className="space-y-4">
              {unresolvedAlerts.length === 0 && resolvedAlerts.length === 0 ? (
                <Alert className="border-green-200 bg-green-50">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  <AlertTitle>All Clear</AlertTitle>
                  <AlertDescription>
                    No security alerts detected. System is operating normally.
                  </AlertDescription>
                </Alert>
              ) : (
                <>
                  {unresolvedAlerts.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="font-semibold text-lg">Active Alerts</h3>
                      {unresolvedAlerts.map((alert) => (
                        <Alert key={alert.id} className={getAlertColor(alert.type)}>
                          <div className="flex items-start justify-between">
                            <div className="flex items-start gap-3">
                              {getAlertIcon(alert.type)}
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <AlertTitle className="text-sm">{alert.title}</AlertTitle>
                                  <Badge variant={getBadgeVariant(alert.type)}>
                                    {alert.type.toUpperCase()}
                                  </Badge>
                                </div>
                                <AlertDescription className="text-sm">
                                  {alert.description}
                                </AlertDescription>
                                <div className="text-xs text-muted-foreground mt-2">
                                  {format(new Date(alert.timestamp), 'MMM dd, yyyy HH:mm:ss')}
                                </div>
                              </div>
                            </div>
                            {alert.actionRequired && (
                              <Button size="sm" variant="outline">
                                Resolve
                              </Button>
                            )}
                          </div>
                        </Alert>
                      ))}
                    </div>
                  )}

                  {resolvedAlerts.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="font-semibold text-lg">Recent Activity</h3>
                      {resolvedAlerts.slice(0, 5).map((alert) => (
                        <Alert key={alert.id} className={getAlertColor(alert.type)}>
                          <div className="flex items-start justify-between">
                            <div className="flex items-start gap-3">
                              {getAlertIcon(alert.type)}
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <AlertTitle className="text-sm">{alert.title}</AlertTitle>
                                  <Badge variant="secondary">RESOLVED</Badge>
                                </div>
                                <AlertDescription className="text-sm">
                                  {alert.description}
                                </AlertDescription>
                                <div className="text-xs text-muted-foreground mt-2">
                                  {format(new Date(alert.timestamp), 'MMM dd, yyyy HH:mm:ss')}
                                </div>
                              </div>
                            </div>
                            <CheckCircle className="h-4 w-4 text-green-500" />
                          </div>
                        </Alert>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
