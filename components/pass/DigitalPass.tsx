"use client";

import React, { useState } from "react";
import { Download, ArrowLeft } from "lucide-react";
import { Button } from "../common/Button";
import { AwsPassTicket, type AwsPassTicketProps } from "./AwsPassTicket";

interface DigitalPassProps {
  pass: {
    id: string;
    passCode: string;
    qrToken: string;
    attendeeName: string;
    enrollmentId: string;
    passTypeName: string;
    eventTitle?: string;
    eventCategory?: string;
    eventDate?: string;
    eventTime?: string;
    venueName?: string;
    venueLocation?: string;
    entryStatus?: string;
    department?: string;
    mobileNumber?: string;
    foodOption?: string;
    selectedTrack?: string;
    baseAmount?: number;
    discountAmount?: number;
    couponCode?: string | null;
    convenienceFee?: number;
    taxAmount?: number;
    taxBreakdown?: AwsPassTicketProps["taxBreakdown"];
    paidAmount?: number;
    paymentStatus?: string;
    paymentDate?: string;
    txnId?: string;
  };
  showActions?: boolean;
}

export const DigitalPass: React.FC<DigitalPassProps> = ({
  pass,
  showActions = true,
}) => {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownloadPdf = async () => {
    try {
      setIsDownloading(true);
      const res = await fetch(`/api/pass/${pass.id}/pdf`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to generate PDF");

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `AWS-SBG-LJIET-${pass.passCode}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch {
      alert("Could not download PDF pass. Please try again.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="flex flex-col items-center w-full max-w-[520px] mx-auto">
      <AwsPassTicket
        passCode={pass.passCode}
        qrToken={pass.qrToken}
        attendeeName={pass.attendeeName}
        enrollmentId={pass.enrollmentId}
        passTypeName={pass.passTypeName || "Builder Pass"}
        eventTitle={pass.eventTitle}
        eventCategory={pass.eventCategory}
        department={pass.department || "Cloud & DevOps"}
        mobileNumber={pass.mobileNumber}
        foodOption={pass.foodOption}
        selectedTrack={pass.selectedTrack}
        eventDate={pass.eventDate}
        eventTime={pass.eventTime}
        venueName={pass.venueName}
        venueLocation={pass.venueLocation}
        baseAmount={pass.baseAmount}
        discountAmount={pass.discountAmount}
        couponCode={pass.couponCode}
        convenienceFee={pass.convenienceFee}
        taxAmount={pass.taxAmount}
        taxBreakdown={pass.taxBreakdown}
        paidAmount={pass.paidAmount}
        paymentStatus={pass.paymentStatus}
        paymentDate={pass.paymentDate}
        txnId={pass.txnId}
      />

      {showActions && (
        <div className="mt-6 flex flex-col w-full max-w-[440px] mx-auto gap-3">
          <Button
            onClick={handleDownloadPdf}
            loading={isDownloading}
            pill={false}
            size="lg"
            icon={<Download className="w-4 h-4" />}
            className="w-full text-sm font-extrabold"
          >
            Download PDF Ticket
          </Button>

          <Button
            href="/portal"
            variant="secondary"
            pill={false}
            size="md"
            icon={<ArrowLeft className="w-4 h-4" />}
            className="w-full text-xs font-semibold"
          >
            View All My Passes
          </Button>
        </div>
      )}
    </div>
  );
};
