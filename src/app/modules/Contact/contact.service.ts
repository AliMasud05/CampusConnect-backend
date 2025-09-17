import httpStatus from "http-status";
import ApiError from "../../../errors/ApiErrors";
import prisma from "../../../shared/prisma";
import { Contact } from "@prisma/client";
import { sendEmail } from "../../utils/sendEmail";
import config from "../../../config";
import { sendAdminEmail } from "../../utils/sendAdminEmail";

const createContact = async (payload: Contact): Promise<Contact> => {
  const result = await prisma.contact.create({
    data: payload,
  });
  await sendAdminEmail(
    "New Contact Notification",
    "contact@hk-academy.com",
    `
    <div style="font-family: Arial, sans-serif; line-height: 1.6;">
      <h2>New Contact</h2>
      <p><strong>Name:</strong> ${result.name}</p>
      <p><strong>Email:</strong> ${result.email}</p>
      <p><strong>Description:</strong> ${result.description}</p>
    `
  );
  return result;
};

const getAllContacts = async (): Promise<Contact[]> => {
  const result = await prisma.contact.findMany();
  return result;
};

const getContactById = async (id: string): Promise<Contact | null> => {
  const result = await prisma.contact.findUnique({
    where: { id },
  });

  if (!result) {
    throw new ApiError(httpStatus.NOT_FOUND, "Contact not found");
  }

  return result;
};

const updateContact = async (
  id: string,
  payload: Partial<Contact>
): Promise<Contact> => {
  const result = await prisma.contact.update({
    where: { id },
    data: payload,
  });
  return result;
};

const deleteContact = async (id: string): Promise<Contact> => {
  const result = await prisma.contact.delete({
    where: { id },
  });
  return result;
};

export const ContactService = {
  createContact,
  getAllContacts,
  getContactById,
  updateContact,
  deleteContact,
};