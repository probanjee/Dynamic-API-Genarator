import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";

interface AuthDialogProps {
  title?: string;
  logo?: string;
  open?: boolean;
  onLogin: () => void;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
}

export function AuthDialog({
  title,
  logo,
  open = false,
  onLogin,
  onOpenChange,
  onClose,
}: AuthDialogProps) {
  const [internalOpen, setInternalOpen] = useState(open);

  useEffect(() => {
    if (!onOpenChange) {
      setInternalOpen(open);
    }
  }, [open, onOpenChange]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (onOpenChange) {
      onOpenChange(nextOpen);
    } else {
      setInternalOpen(nextOpen);
    }

    if (!nextOpen) {
      onClose?.();
    }
  };

  return (
    <Dialog
      open={onOpenChange ? open : internalOpen}
      onOpenChange={handleOpenChange}
    >
      <DialogContent className="w-[400px] p-6 text-left">
        <div className="flex flex-col items-start gap-3">
          {logo ? (
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#111827]/10 bg-[#eceff4]">
              <img
                src={logo}
                alt="APIForge mark"
                className="h-6 w-6 rounded-sm"
              />
            </div>
          ) : null}

          {title ? (
            <DialogTitle className="text-lg font-medium text-[#111827]">
              {title}
            </DialogTitle>
          ) : null}
          <DialogDescription className="text-sm text-[#4b5565]">
            Sign in to access your API projects
          </DialogDescription>
        </div>

        <DialogFooter className="pt-2">
          <Button onClick={onLogin} className="w-full">
            Sign in
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
