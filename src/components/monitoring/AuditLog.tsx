
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, Calendar, User, Database } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { formatDateBR } from '@/utils/dateUtils';

interface AuditEntry {
  id: string;
  action: string;
  table_name: string;
  user_id: string;
  user_name: string;
  timestamp: string;
  details: string;
  ip_address?: string;
}

export function AuditLog() {
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [tableFilter, setTableFilter] = useState('all');

  // Simulated audit data - in a real implementation, this would come from a proper audit system
  const { data: auditEntries, isLoading } = useQuery({
    queryKey: ['audit-log', searchTerm, actionFilter, tableFilter],
    queryFn: async () => {
      // This is a placeholder - in a real implementation, you'd have an audit table
      const mockData: AuditEntry[] = [
        {
          id: '1',
          action: 'INSERT',
          table_name: 'members',
          user_id: 'user-1',
          user_name: 'Admin User',
          timestamp: new Date().toISOString(),
          details: 'Created new member: João Silva',
          ip_address: '192.168.1.100'
        },
        {
          id: '2',
          action: 'UPDATE',
          table_name: 'member_production',
          user_id: 'user-1',
          user_name: 'Admin User',
          timestamp: new Date(Date.now() - 3600000).toISOString(),
          details: 'Updated production quantity for member Maria Santos',
          ip_address: '192.168.1.100'
        },
        {
          id: '3',
          action: 'DELETE',
          table_name: 'contracts',
          user_id: 'user-2',
          user_name: 'Manager User',
          timestamp: new Date(Date.now() - 7200000).toISOString(),
          details: 'Deleted expired contract #12345',
          ip_address: '192.168.1.101'
        }
      ];

      // Apply filters
      let filtered = mockData;
      
      if (searchTerm) {
        filtered = filtered.filter(entry => 
          entry.details.toLowerCase().includes(searchTerm.toLowerCase()) ||
          entry.user_name.toLowerCase().includes(searchTerm.toLowerCase())
        );
      }

      if (actionFilter !== 'all') {
        filtered = filtered.filter(entry => entry.action === actionFilter);
      }

      if (tableFilter !== 'all') {
        filtered = filtered.filter(entry => entry.table_name === tableFilter);
      }

      return filtered;
    },
    refetchInterval: 30000
  });

  const getActionColor = (action: string) => {
    switch (action) {
      case 'INSERT': return 'bg-green-100 text-green-800';
      case 'UPDATE': return 'bg-blue-100 text-blue-800';
      case 'DELETE': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const uniqueTables = [...new Set(auditEntries?.map(entry => entry.table_name) || [])];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Audit Log</CardTitle>
        <CardDescription>
          Track all system activities and data modifications
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search audit entries..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filter by action" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actions</SelectItem>
              <SelectItem value="INSERT">Insert</SelectItem>
              <SelectItem value="UPDATE">Update</SelectItem>
              <SelectItem value="DELETE">Delete</SelectItem>
            </SelectContent>
          </Select>
          <Select value={tableFilter} onValueChange={setTableFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Filter by table" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Tables</SelectItem>
              {uniqueTables.map(table => (
                <SelectItem key={table} value={table}>{table}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Table</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>IP Address</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8">
                    Loading audit entries...
                  </TableCell>
                </TableRow>
              ) : auditEntries?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8">
                    No audit entries found
                  </TableCell>
                </TableRow>
              ) : (
                auditEntries?.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="font-mono text-sm">
                      {formatDateBR(entry.timestamp, 'dd/MM/yyyy HH:mm:ss')}
                    </TableCell>
                    <TableCell>
                      <Badge className={getActionColor(entry.action)}>
                        {entry.action}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <code className="text-sm bg-gray-100 px-2 py-1 rounded">
                        {entry.table_name}
                      </code>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        {entry.user_name}
                      </div>
                    </TableCell>
                    <TableCell>{entry.details}</TableCell>
                    <TableCell className="font-mono text-sm">
                      {entry.ip_address || 'N/A'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
