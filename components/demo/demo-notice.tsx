"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { Modal, ModalHeader, ModalFooter, ModalBody, ModalTrigger } from "@/components/base/modal/modal";
import { AppButton, AppLink } from "@/components/ui/actions";
import { useDemo } from "@/components/demo/demo-provider";

export function DemoNotice() {
  const pathname = usePathname();
  const { reset, temporary } = useDemo();
  const [resetError, setResetError] = useState(false);
  const [message, setMessage] = useState("");
  const [isResetOpen, setIsResetOpen] = useState(false);

  if (!pathname.startsWith("/demo/people")) return null;

  return <>
    <aside className="demo-announcement" aria-label="Demo announcement">
      <div className="page-width demo-announcement-inner">
        <p><strong>You’re trying the demo.</strong> <span>Fictional people. {temporary ? "Changes last in this tab." : "Changes stay in this browser."}</span></p>
        <div className="demo-announcement-actions">
          <ModalTrigger isOpen={isResetOpen} onOpenChange={(open) => { setIsResetOpen(open); if (open) setResetError(false); }}>
            <AppButton variant="ghost">Reset</AppButton>
            <Modal role="alertdialog" isDismissable={false} size="sm" className="imet-modal imet-modal-panel">
              {({ close }) => <>
                <ModalHeader title="Reset this demo?" description="This replaces your changes with the original 18 fictional people. It affects only this browser." showCloseButton={false} />
                {resetError && <ModalBody><p role="alert">The demo could not be reset. Browser storage may be blocked or full. Cancel to keep your current collection.</p></ModalBody>}
                <ModalFooter><AppButton variant="secondary" autoFocus onClick={() => { setIsResetOpen(false); close(); }}>Cancel</AppButton><AppButton onClick={() => { if (reset()) { setMessage("Demo reset. The original people are back."); setIsResetOpen(false); close(); } else setResetError(true); }}>Reset demo</AppButton></ModalFooter>
              </>}
            </Modal>
          </ModalTrigger>
          <AppLink href="/" variant="ghost">Exit</AppLink>
        </div>
      </div>
    </aside>
    <span role="status" className="sr-only">{message}</span>
  </>;
}

export function StorageError() {
  const { error, retry, useTemporary } = useDemo();
  if (!error) return null;
  return <section className="storage-error" aria-label="Demo storage error"><p role="alert">{error}</p><div className="action-row"><AppButton variant="secondary" onClick={retry}>Retry</AppButton><AppButton variant="ghost" onClick={useTemporary}>Use without saving</AppButton></div></section>;
}
