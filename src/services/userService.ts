import { AccountStatus, BusinessInquiry, User } from '../types';
import { adminService } from './adminService';
import { contactService, SubmitBusinessInquiryPayload } from './contactService';

export const userService = {
  async listUsers(): Promise<User[]> {
    return adminService.listUsers();
  },

  async updateUserStatus(userId: string, status: AccountStatus): Promise<void> {
    await adminService.updateUserStatus(userId, status);
  },

  async submitContactInquiry(
    inquiry: SubmitBusinessInquiryPayload
  ): Promise<BusinessInquiry> {
    return contactService.submitBusinessInquiry(inquiry);
  },
};
